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

enum TxFailureStage : uint32_t {
    TX_FAILURE_NONE = 0,
    TX_FAILURE_INVALID_CONTEXT = 1,
    TX_FAILURE_INVALID_BUS = 2,
    TX_FAILURE_POLICY_BEFORE_WAIT = 3,
    TX_FAILURE_POLICY_AFTER_WAIT = 4,
    TX_FAILURE_SEMAPHORE_TIMEOUT = 5,
    TX_FAILURE_ADD_TX = 6,
    TX_FAILURE_EMERGENCY_POLICY = 7,
};

uint32_t CanTxWaitTicks()
{
    const uint32_t tickFrequency = osKernelGetTickFreq();
    if (tickFrequency == 0) return 1;
    const uint64_t ticks = (static_cast<uint64_t>(CAN_TX_WAIT_MS) * tickFrequency + 999) / 1000;
    return ticks == 0 ? 1 : static_cast<uint32_t>(ticks);
}

void RecordTxFailure(CAN_context* ctx, TxFailureStage stage,
                     uint8_t node, uint8_t command)
{
    if (!ctx) return;
    ctx->tx_last_fail_stage = static_cast<uint32_t>(stage);
    ctx->tx_last_fail_node_id = node;
    ctx->tx_last_fail_command = command;
}

bool RecoverIdleTxToken(CAN_context* ctx)
{
    if (!ctx || !ctx->handle || ctx->txTokenMailbox == 0) return false;
    if (HAL_CAN_GetTxMailboxesFreeLevel(ctx->handle) != 3) return false;
    const uint32_t mask = __get_PRIMASK();
    __disable_irq();
    const bool idle = ctx->txTokenMailbox != 0 &&
        HAL_CAN_GetTxMailboxesFreeLevel(ctx->handle) == 3;
    if (idle) ctx->txTokenMailbox = 0;
    __set_PRIMASK(mask);
    if (!idle) return false;
    ++ctx->tx_token_recover_cnt;
    osSemaphoreRelease(ctx->handle->Instance == CAN1 ? sem_can1_tx : sem_can2_tx);
    return true;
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

// HAL 返回邮箱掩码，回调传入下标。旧急停回调到达时同一邮箱可能已装入新帧。
static void ReleaseTxToken(CAN_context* ctx, uint8_t mailbox)
{
    // 发送完成/中止回调已经证明该邮箱的状态发生变化，不再依赖回调时刻的 TSR 读数。
    // 某些时序下 TSR 的 TME 位尚未同步，额外判断会遗留发送令牌，导致后续命令误报发送失败。
    if (ctx->txTokenMailbox != (1u << mailbox)) return;
    ctx->txTokenMailbox = 0;
    osSemaphoreRelease(ctx->handle->Instance == CAN1 ? sem_can1_tx : sem_can2_tx);
}

void tx_complete_callback(CAN_HandleTypeDef* hcan, uint8_t mailbox_idx)
{
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx) return;
    ctx->tx_complete_cnt++;
    ReleaseTxToken(ctx, mailbox_idx);
}

void tx_aborted_callback(CAN_HandleTypeDef* hcan, uint8_t mailbox_idx)
{
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx)
        return;
    ctx->TxMailboxAbortCallbackCnt++;
    ctx->tx_abort_cnt++;

    ReleaseTxToken(ctx, mailbox_idx);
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
    CAN_context* ctx = get_can_ctx(hcan);
    if (!ctx) return;
    const uint32_t original_error = hcan->ErrorCode;
    ctx->ErrorCallbackCnt++;
    ctx->tx_last_error_code = original_error;

    // 硬件已开自动重传。仅 HAL 收到 RQCP 后的邮箱终态回收令牌；
    // 预警、错误被动等总线事件仍可能在重试中，不能提前放行或重发已撤销的帧。
    constexpr uint32_t terminal[] = {
        HAL_CAN_ERROR_TX_ALST0 | HAL_CAN_ERROR_TX_TERR0,
        HAL_CAN_ERROR_TX_ALST1 | HAL_CAN_ERROR_TX_TERR1,
        HAL_CAN_ERROR_TX_ALST2 | HAL_CAN_ERROR_TX_TERR2
    };
    for (uint8_t mailbox = 0; mailbox < 3; ++mailbox) {
        if (!(original_error & terminal[mailbox])) continue;
        hcan->ErrorCode &= ~terminal[mailbox];
        ctx->tx_error_cnt++;
        ReleaseTxToken(ctx, mailbox);
    }

    if (hcan->ErrorCode)
        ctx->unexpected_errors++;
}

bool CanSendMessage(CAN_context* canCtx, uint8_t* txData, CAN_TxHeaderTypeDef* txHeader,
                    bool emergencyHold)
{
    extern DummyRobot dummy;
    const uint8_t node = txHeader ? static_cast<uint8_t>(txHeader->StdId >> 7) : 0;
    const uint8_t command = txHeader ? static_cast<uint8_t>(txHeader->StdId & 0x7f) : 0;
    if (!canCtx || !canCtx->handle || !txHeader || !txData) {
        if (canCtx) {
            ++canCtx->tx_invalid_context_cnt;
            RecordTxFailure(canCtx, TX_FAILURE_INVALID_CONTEXT, node, command);
        }
        return false;
    }
    const bool isCan1 = canCtx->handle->Instance == CAN1;
    if (!isCan1 && canCtx->handle->Instance != CAN2) {
        ++canCtx->tx_invalid_context_cnt;
        RecordTxFailure(canCtx, TX_FAILURE_INVALID_BUS, node, command);
        return false;
    }
    const uint32_t epoch = dummy.stopEpoch;
    canCtx->tx_attempt_cnt++;
    canCtx->tx_last_node_id = static_cast<uint8_t>(txHeader->StdId >> 7);
    canCtx->tx_last_command = command;
    if (isCan1 && !dummy.CanTransmit(command, txData, emergencyHold)) {
        canCtx->tx_policy_reject_cnt++;
        RecordTxFailure(canCtx, TX_FAILURE_POLICY_BEFORE_WAIT, node, command);
        return false;
    }
    if (isCan1 && dummy.robotState == DummyRobot::STATE_EMERGENCY_STOP &&
        (command == 0x04 || command == 0x01)) {
        // 急停不等待普通发送信号量；撤销尚未发出的普通报文并直接抢占邮箱。
        const uint32_t mask = __get_PRIMASK();
        __disable_irq();
        if (epoch != dummy.stopEpoch || dummy.robotState != DummyRobot::STATE_EMERGENCY_STOP ||
            !dummy.CanTransmit(command, txData, emergencyHold)) {
            canCtx->tx_policy_reject_cnt++;
            RecordTxFailure(canCtx, TX_FAILURE_EMERGENCY_POLICY, node, command);
            __set_PRIMASK(mask);
            return false;
        }
        static uint32_t abortedEpoch = 0;
        // 每次急停只撤销一次，后续重试不能撤销已经排入的制动和保持使能报文。
        if (abortedEpoch != epoch) {
            // TSR 的 RQCP 位写一清零，不能读改写，否则会吞掉尚未处理的完成中断。
            canCtx->handle->Instance->TSR = CAN_TSR_ABRQ0 | CAN_TSR_ABRQ1 | CAN_TSR_ABRQ2;
            abortedEpoch = epoch;
        }
        uint32_t mailbox = 0;
        const auto result = HAL_CAN_AddTxMessage(canCtx->handle, txHeader, txData, &mailbox);
        // 若撤销已生效、旧回调还未执行，急停复用了该空槽，需要补还旧帧的令牌。
        const bool reclaim = result == HAL_OK && canCtx->txTokenMailbox == mailbox;
        if (reclaim) canCtx->txTokenMailbox = 0;
        if (result == HAL_OK) {
            canCtx->tx_msg_cnt++;
        } else {
            canCtx->tx_add_fail_cnt++;
            canCtx->tx_last_error_code = canCtx->handle->ErrorCode;
        }
        __set_PRIMASK(mask);
        if (reclaim) osSemaphoreRelease(sem_can1_tx);
        return result == HAL_OK;
    }
    // 发送等待有明确的毫秒上限；超时放弃本次发送，由在线查询层负责有限重试。
    const auto token = isCan1 ? sem_can1_tx : sem_can2_tx;
    if (osSemaphoreAcquire(token, CanTxWaitTicks()) != osOK &&
        (!RecoverIdleTxToken(canCtx) || osSemaphoreAcquire(token, 1) != osOK)) {
        canCtx->tx_semaphore_timeout_cnt++;
        RecordTxFailure(canCtx, TX_FAILURE_SEMAPHORE_TIMEOUT, node, command);
        return false;
    }
    const uint32_t mask = __get_PRIMASK();
    __disable_irq();
    // 等待令牌期间可能进入急停，不能让上一轮的运动或使能指令越过制动。
    const bool query = command >= 0x20 && command <= 0x2e;
    if (isCan1 && ((!query && epoch != dummy.stopEpoch) ||
                   !dummy.CanTransmit(command, txData, emergencyHold))) {
        canCtx->tx_policy_reject_cnt++;
        RecordTxFailure(canCtx, TX_FAILURE_POLICY_AFTER_WAIT, node, command);
        __set_PRIMASK(mask);
        osSemaphoreRelease(token);
        return false;
    }
    const bool standard = isCan1 && txHeader->IDE == CAN_ID_STD && txHeader->DLC == 8;
    const bool angle = standard && command == 0x23 && txHeader->RTR == CAN_RTR_REMOTE;
    // 运动指令也会产生 0x23 回包，但只能合并纯查询，不能跳过运动指令。
    const bool responds = standard && txHeader->RTR == CAN_RTR_DATA &&
        (command == 0x07 || ((command == 0x05 || command == 0x06) && txData[4] != 0));
    if (angle && canCtx->angles.join(node, HAL_GetTick())) {
        __set_PRIMASK(mask);
        osSemaphoreRelease(token);
        return true;
    }
    uint32_t mailbox = 0;
    const auto result = HAL_CAN_AddTxMessage(canCtx->handle, txHeader, txData, &mailbox);
    if (result == HAL_OK) {
        canCtx->txTokenMailbox = mailbox;
        if (angle || responds) canCtx->angles.submitted(node, HAL_GetTick());
        canCtx->tx_msg_cnt++;
    } else {
        canCtx->tx_add_fail_cnt++;
        canCtx->tx_last_error_code = canCtx->handle->ErrorCode;
        RecordTxFailure(canCtx, TX_FAILURE_ADD_TX, node, command);
    }
    __set_PRIMASK(mask);
    if (result != HAL_OK) osSemaphoreRelease(token);
    return result == HAL_OK;
}

