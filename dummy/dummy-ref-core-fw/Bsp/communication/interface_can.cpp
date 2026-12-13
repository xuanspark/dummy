/*
* 零配置节点 ID 协商
* -------------------------------
*
* 心跳报文：负载为 8 字节唯一序列号的报文。
* 普通报文：除心跳之外的任何报文。
*
* 所有节点必须遵守以下四条规则：
*
* a) 某个时刻节点必须认为某 ID 已被其他节点占用，如果满足以下任一条件：
*    - 在过去 1 秒内收到了带该 ID 且非本机发送的心跳报文
*    - 在过去 1 秒内本机尝试发送该 ID 的心跳报文但失败（未被 ACK）
*
* b) 某个时刻节点必须认为某 ID 未被本机拥有，如果：
*    在过去 1 秒内本机未成功发送过该 ID 的心跳报文。
*
* c) 某个时刻节点不得发送带被占用 ID 的心跳报文。
*
* d) 某个时刻节点不得发送带未本机拥有 ID 的普通报文。
*
* 硬件资源分配
* -------------------
*   RX FIFO0：
*       - filter bank 0：心跳报文
*/

#include "common_inc.h"
#include <stm32f4xx_hal.h>
#include <cmsis_os.h>

namespace {
constexpr uint32_t CAN_TX_WAIT_MS = 20;

uint32_t CanTxWaitTicks()
{
    const uint32_t tickFrequency = osKernelGetTickFreq();
    if (tickFrequency == 0) return 1;
    const uint64_t ticks = (static_cast<uint64_t>(CAN_TX_WAIT_MS) * tickFrequency + 999) / 1000;
    return ticks == 0 ? 1 : static_cast<uint32_t>(ticks);
}
}

// 定义于 CubeMX 生成的 can.c
extern CAN_HandleTypeDef hcan1;
extern CAN_HandleTypeDef hcan2;

CAN_context can1Ctx;
CAN_context can2Ctx;
static CAN_context* ctxs = nullptr;
static CAN_RxHeaderTypeDef headerRx;
static uint8_t data[8];


struct CAN_context* get_can_ctx(CAN_HandleTypeDef* hcan)
{
    if (hcan->Instance == CAN1)
        return &can1Ctx;
    else if (hcan->Instance == CAN2)
        return &can2Ctx;
    else
        return nullptr;
}

bool StartCanServer(CAN_TypeDef* hcan)
{
    if (hcan == CAN1)
    {
        ctxs = &can1Ctx;
        ctxs->handle = &hcan1;
    } else if (hcan == CAN2)
    {
        ctxs = &can2Ctx;
        ctxs->handle = &hcan2;
    } else
        return false; // 上面两个判断都不命中，返回失败

    HAL_StatusTypeDef status;

    ctxs->node_id = 0;
    ctxs->serial_number = serialNumber;
    osSemaphoreDef(sem_send_heartbeat);
    ctxs->sem_send_heartbeat = osSemaphoreNew(1, 0, osSemaphore(sem_send_heartbeat));
    if (!ctxs->sem_send_heartbeat)
        return false;

    //// 设置接收过滤器（全接受）
    CAN_FilterTypeDef sFilterConfig = {
        .FilterIdHigh = 0x0000,
        .FilterIdLow = 0x0000,
        .FilterMaskIdHigh = 0x0000,
        .FilterMaskIdLow = 0x0000,
        .FilterFIFOAssignment = CAN_RX_FIFO0,
        .FilterBank = 0,
        .FilterMode = CAN_FILTERMODE_IDMASK,
        .FilterScale = CAN_FILTERSCALE_16BIT, // 两个 16-bit 过滤器
        .FilterActivation = ENABLE,
        .SlaveStartFilterBank = 0
    };
    status = HAL_CAN_ConfigFilter(ctxs->handle, &sFilterConfig);
    if (status != HAL_OK)
        return false;

    status = HAL_CAN_Start(ctxs->handle);
    if (status != HAL_OK)
        return false;

    status = HAL_CAN_ActivateNotification(ctxs->handle,
                                          CAN_IT_TX_MAILBOX_EMPTY |
                                          CAN_IT_RX_FIFO0_MSG_PENDING | CAN_IT_RX_FIFO1_MSG_PENDING |
                                          /* 实际主要依赖上面两项 "MSG_PENDING"，以下是安全冷备 */
                                          CAN_IT_RX_FIFO0_FULL | CAN_IT_RX_FIFO1_FULL |
                                          CAN_IT_RX_FIFO0_OVERRUN | CAN_IT_RX_FIFO1_OVERRUN |
                                          CAN_IT_WAKEUP | CAN_IT_SLEEP_ACK |
                                          CAN_IT_ERROR_WARNING | CAN_IT_ERROR_PASSIVE |
                                          CAN_IT_BUSOFF | CAN_IT_LAST_ERROR_CODE |
                                          CAN_IT_ERROR);
    if (status != HAL_OK)
        return false;

    return true;
}

void tx_complete_callback(CAN_HandleTypeDef* hcan, uint8_t mailbox_idx)
{
    CAN_context* ctx = get_can_ctx(hcan);
    if (ctx) ctx->tx_complete_cnt++;

    if (hcan->Instance == CAN1)
        osSemaphoreRelease(sem_can1_tx);
    else if (hcan->Instance == CAN2)
        osSemaphoreRelease(sem_can2_tx);
}

void tx_aborted_callback(CAN_HandleTypeDef* hcan, uint8_t mailbox_idx)
{
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx)
        return;
    ctx->TxMailboxAbortCallbackCnt++;
    ctx->tx_abort_cnt++;

    // 修复：abort 同样意味着邮箱不再持有该消息，必须释放对应 TX 信号量，
    // 否则 CanSendMessage 中的 osSemaphoreAcquire 会永久阻塞 ASCII 处理线程。
    if (hcan->Instance == CAN1)
        osSemaphoreRelease(sem_can1_tx);
    else if (hcan->Instance == CAN2)
        osSemaphoreRelease(sem_can2_tx);
}

void tx_error(CAN_context* ctx, uint8_t mailbox_idx)
{
    // 修复：原本是空函数。CAN 总线上无节点应答时（例如 REF 板单飞），
    // HAL_CAN_ErrorCallback 走 TX_TERR{0,1,2} 分支调到这里 —— 必须把
    // 对应 CAN TX 信号量释放，否则配对的 osSemaphoreAcquire 永远等不到回调，
    // 会拖死整个 ASCII 命令处理线程，使 #ONLINE / #GET_DCE 等触 CAN 命令把
    // 后续所有命令拖累超时（host-pc 端表现为"中毒"）。
    if (!ctx)
        return;
    ctx->tx_error_cnt++;
    if (ctx->handle->Instance == CAN1)
        osSemaphoreRelease(sem_can1_tx);
    else if (ctx->handle->Instance == CAN2)
        osSemaphoreRelease(sem_can2_tx);
}

void HAL_CAN_TxMailbox0CompleteCallback(CAN_HandleTypeDef* hcan)
{ tx_complete_callback(hcan, 0); }

void HAL_CAN_TxMailbox1CompleteCallback(CAN_HandleTypeDef* hcan)
{ tx_complete_callback(hcan, 1); }

void HAL_CAN_TxMailbox2CompleteCallback(CAN_HandleTypeDef* hcan)
{ tx_complete_callback(hcan, 2); }

void HAL_CAN_TxMailbox0AbortCallback(CAN_HandleTypeDef* hcan)
{ tx_aborted_callback(hcan, 0); }

void HAL_CAN_TxMailbox1AbortCallback(CAN_HandleTypeDef* hcan)
{ tx_aborted_callback(hcan, 1); }

void HAL_CAN_TxMailbox2AbortCallback(CAN_HandleTypeDef* hcan)
{ tx_aborted_callback(hcan, 2); }

void HAL_CAN_RxFifo0MsgPendingCallback(CAN_HandleTypeDef* hcan)
{
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx) return;
    ctx->received_msg_cnt++;

    HAL_StatusTypeDef status = HAL_CAN_GetRxMessage(hcan, CAN_RX_FIFO0, &headerRx, data);
    if (status != HAL_OK)
    {
        ctx->unexpected_errors++;
        return;
    }

    OnCanMessage(ctx, &headerRx, data);
}

void HAL_CAN_RxFifo0FullCallback(CAN_HandleTypeDef* hcan)
{ if (get_can_ctx(hcan)) get_can_ctx(hcan)->RxFifo0FullCallbackCnt++; }

void HAL_CAN_RxFifo1MsgPendingCallback(CAN_HandleTypeDef* hcan)
{ if (get_can_ctx(hcan)) get_can_ctx(hcan)->RxFifo1MsgPendingCallbackCnt++; }

void HAL_CAN_RxFifo1FullCallback(CAN_HandleTypeDef* hcan)
{ if (get_can_ctx(hcan)) get_can_ctx(hcan)->RxFifo1FullCallbackCnt++; }

void HAL_CAN_SleepCallback(CAN_HandleTypeDef* hcan)
{ if (get_can_ctx(hcan)) get_can_ctx(hcan)->SleepCallbackCnt++; }

void HAL_CAN_WakeUpFromRxMsgCallback(CAN_HandleTypeDef* hcan)
{ if (get_can_ctx(hcan)) get_can_ctx(hcan)->WakeUpFromRxMsgCallbackCnt++; }

// HAL 会在错误回调前清掉 LEC。发送和接收中断也可能先处理错误。
extern "C" void CaptureCan1Error(void)
{
    if (!(CAN1->MSR & CAN_MSR_ERRI)) return;
    can1Ctx.errorEsr = CAN1->ESR;
    can1Ctx.errorTsr = CAN1->TSR;
    for (unsigned i = 0; i < 3; ++i)
        can1Ctx.errorMailbox[i] = CAN1->sTxMailBox[i].TIR;
    can1Ctx.errorTick = HAL_GetTick();
    can1Ctx.errorCaptured = true;
}

void HAL_CAN_ErrorCallback(CAN_HandleTypeDef* hcan)
{
    //__asm volatile ("bkpt");
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx) return;
    volatile uint32_t original_error = hcan->ErrorCode;
    ctx->ErrorCallbackCnt++;
    ctx->tx_last_error_code = original_error;

    // 处理 3 个 TX 邮箱的发送错误（主要为 NAK / Bus-Off / 付错重传超限）
    if (hcan->ErrorCode & HAL_CAN_ERROR_TX_ALST0)
    {
        SET_BIT(hcan->Instance->sTxMailBox[0].TIR, CAN_TI0R_TXRQ);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_ALST0;
    } else if (hcan->ErrorCode & HAL_CAN_ERROR_TX_TERR0)
    {
        tx_error(ctx, 0);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_EWG;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_ACK;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_TERR0;
    }

    if (hcan->ErrorCode & HAL_CAN_ERROR_TX_ALST1)
    {
        SET_BIT(hcan->Instance->sTxMailBox[1].TIR, CAN_TI1R_TXRQ);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_ALST1;
    } else if (hcan->ErrorCode & HAL_CAN_ERROR_TX_TERR1)
    {
        tx_error(ctx, 1);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_EWG;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_ACK;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_TERR1;
    }

    if (hcan->ErrorCode & HAL_CAN_ERROR_TX_ALST2)
    {
        SET_BIT(hcan->Instance->sTxMailBox[2].TIR, CAN_TI2R_TXRQ);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_ALST2;
    } else if (hcan->ErrorCode & HAL_CAN_ERROR_TX_TERR2)
    {
        tx_error(ctx, 2);
        hcan->ErrorCode &= ~HAL_CAN_ERROR_EWG;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_ACK;
        hcan->ErrorCode &= ~HAL_CAN_ERROR_TX_TERR2;
    }

    if (hcan->ErrorCode)
        ctx->unexpected_errors++;
}

bool CanSendMessage(CAN_context* canCtx, uint8_t* txData, CAN_TxHeaderTypeDef* txHeader)
{
    extern DummyRobot dummy;
    if (!canCtx || !canCtx->handle) return false;
    uint8_t command = txHeader->StdId & 0x7f;
    canCtx->tx_attempt_cnt++;
    canCtx->tx_last_node_id = static_cast<uint8_t>(txHeader->StdId >> 7);
    canCtx->tx_last_command = command;
    if (canCtx->handle->Instance == CAN1 && !dummy.CanTransmit(command, txData)) {
        canCtx->tx_policy_reject_cnt++;
        return false;
    }
    if (canCtx->handle->Instance == CAN1 && dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP &&
        (command == 0x04 || command == 0x01)) {
        // 急停不等待普通发送信号量；撤销尚未发出的普通报文并直接抢占邮箱。
        uint32_t mask = __get_PRIMASK();
        __disable_irq();
        static uint32_t abortedEpoch = 0;
        // 每次急停只撤销一次，后续重试不能撤销已经排入的制动和保持使能报文。
        if (abortedEpoch != dummy.stopEpoch) {
            HAL_CAN_AbortTxRequest(canCtx->handle, CAN_TX_MAILBOX0 | CAN_TX_MAILBOX1 | CAN_TX_MAILBOX2);
            abortedEpoch = dummy.stopEpoch;
        }
        uint32_t mailbox;
        auto result = HAL_CAN_AddTxMessage(canCtx->handle, txHeader, txData, &mailbox);
        __set_PRIMASK(mask);
        if (result == HAL_OK) {
            canCtx->tx_msg_cnt++;
        } else {
            canCtx->tx_add_fail_cnt++;
            canCtx->tx_last_error_code = canCtx->handle->ErrorCode;
        }
        return result == HAL_OK;
    }
    // 发送等待有明确的毫秒上限；超时放弃本次发送，由在线查询层负责有限重试。
    osStatus semaphore_status;
    const uint32_t waitTicks = CanTxWaitTicks();
    if (canCtx->handle->Instance == CAN1)
        semaphore_status = osSemaphoreAcquire(sem_can1_tx, waitTicks);
    else if (canCtx->handle->Instance == CAN2)
        semaphore_status = osSemaphoreAcquire(sem_can2_tx, waitTicks);
    else
        return false;

    if (semaphore_status == osOK) {
        uint32_t mask = __get_PRIMASK();
        __disable_irq();
        bool allowed = canCtx->handle->Instance != CAN1 || dummy.CanTransmit(command, txData);
        if (!allowed) canCtx->tx_policy_reject_cnt++;
        const uint8_t node = txHeader->StdId >> 7;
        const bool angle = allowed && canCtx->handle->Instance == CAN1 && command == 0x23 &&
                           txHeader->IDE == CAN_ID_STD && txHeader->RTR == CAN_RTR_DATA;
        // 在取得邮箱后判断，避免等待信号量期间已有回包到达。
        if (angle && canCtx->angles.join(node, HAL_GetTick())) {
            __set_PRIMASK(mask);
            osSemaphoreRelease(sem_can1_tx);
            return true;
        }
        HAL_StatusTypeDef result = allowed ?
            HAL_CAN_AddTxMessage(canCtx->handle, txHeader, txData, &canCtx->last_heartbeat_mailbox) : HAL_ERROR;
        if (angle && result == HAL_OK) canCtx->angles.submitted(node, HAL_GetTick());
        __set_PRIMASK(mask);
        if (result != HAL_OK) {
            if (allowed) {
                canCtx->tx_add_fail_cnt++;
                canCtx->tx_last_error_code = canCtx->handle->ErrorCode;
            }
            if (canCtx->handle->Instance == CAN1) osSemaphoreRelease(sem_can1_tx);
            else osSemaphoreRelease(sem_can2_tx);
        } else {
            canCtx->tx_msg_cnt++;
        }
        return result == HAL_OK;
    }
    // 拿不到就直接返回 —— 上层 osDelay + 回调超时已经能识别该节点没回包。
    canCtx->tx_semaphore_timeout_cnt++;
    return false;
}

