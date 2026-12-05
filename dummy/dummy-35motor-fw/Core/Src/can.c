/**
  ******************************************************************************
  * @file    can.c
  * @brief   This file provides code for the configuration
  *          of the CAN instances.
  ******************************************************************************
  * @attention
  *
  * <h2><center>&copy; Copyright (c) 2021 STMicroelectronics.
  * All rights reserved.</center></h2>
  *
  * This software component is licensed by ST under BSD 3-Clause license,
  * the "License"; You may not use this file except in compliance with the
  * License. You may obtain a copy of the License at:
  *                        opensource.org/licenses/BSD-3-Clause
  *
  ******************************************************************************
  */

/* Includes ------------------------------------------------------------------*/
#include "can.h"

/* USER CODE BEGIN 0 */
#include "common_inc.h"
#include "configurations.h"

CAN_TxHeaderTypeDef TxHeader;
CAN_RxHeaderTypeDef RxHeader;
uint8_t TxData[8];
uint8_t RxData[8];
uint32_t TxMailbox;

/* 诊断计数，仅供调试器读取：
   canErrorCount  主循环轮询到的新总线错误码次数及收发接口失败次数（下限值，非逐帧计数）
   canLastError   最近一次记录时的 ESR 原值（含 TEC/REC/LEC/离线标志）或 HAL 错误码
   canRecoveryPending 离线超时后待执行的外设重建标志
   canRecoveryCount   外设重建次数 */
static volatile uint32_t canErrorCount;
static volatile uint32_t canLastError;
static volatile uint8_t canRecoveryPending;
static uint32_t canLastRecoveryTick;
static volatile uint32_t canRecoveryCount;
static uint32_t canBusOffSinceTick;

/* 错误主动/警告/被动均由 CAN 控制器按协议自行处理，不做软件干预；
   离线由硬件自动恢复（AutoBusOff），只有离线持续超过该时长才重建外设。 */
#define CAN_BUSOFF_RECOVERY_MS 500U

/* USER CODE END 0 */

CAN_HandleTypeDef hcan;

/* CAN init function */
HAL_StatusTypeDef MX_CAN_Init(void)
{

  /* USER CODE BEGIN CAN_Init 0 */

  /* USER CODE END CAN_Init 0 */

  /* USER CODE BEGIN CAN_Init 1 */

  /* USER CODE END CAN_Init 1 */
  hcan.Instance = CAN1;
  hcan.Init.Prescaler = 4;
  hcan.Init.Mode = CAN_MODE_NORMAL;
  hcan.Init.SyncJumpWidth = CAN_SJW_1TQ;
  hcan.Init.TimeSeg1 = CAN_BS1_5TQ;
  hcan.Init.TimeSeg2 = CAN_BS2_3TQ;
  hcan.Init.TimeTriggeredMode = DISABLE;
  hcan.Init.AutoBusOff = ENABLE;
  hcan.Init.AutoWakeUp = ENABLE;
  hcan.Init.AutoRetransmission = ENABLE;
  hcan.Init.ReceiveFifoLocked = DISABLE;
  hcan.Init.TransmitFifoPriority = DISABLE;
  if (HAL_CAN_Init(&hcan) != HAL_OK)
  {
    return HAL_ERROR;
  }
  /* USER CODE BEGIN CAN_Init 2 */
    CAN_FilterTypeDef sFilterConfig;
    //filter one (stack light blink)
    sFilterConfig.FilterBank = 0;
    sFilterConfig.FilterMode = CAN_FILTERMODE_IDMASK;
    sFilterConfig.FilterScale = CAN_FILTERSCALE_32BIT;
    sFilterConfig.FilterIdHigh = 0x0000;
    sFilterConfig.FilterIdLow = 0x0000;
    sFilterConfig.FilterMaskIdHigh = 0x0000;
    sFilterConfig.FilterMaskIdLow = 0x0000;
    sFilterConfig.FilterFIFOAssignment = CAN_RX_FIFO0;
    sFilterConfig.FilterActivation = ENABLE;
    sFilterConfig.SlaveStartFilterBank = 14;
    if (HAL_CAN_ConfigFilter(&hcan, &sFilterConfig) != HAL_OK)
    {
        return HAL_ERROR;
    }

    if (HAL_CAN_Start(&hcan) != HAL_OK)
    {
        return HAL_ERROR;
    }

    if (HAL_CAN_ActivateNotification(&hcan,
                                     CAN_IT_TX_MAILBOX_EMPTY |
                                     CAN_IT_RX_FIFO0_MSG_PENDING | CAN_IT_RX_FIFO1_MSG_PENDING |
                                     CAN_IT_RX_FIFO0_FULL | CAN_IT_RX_FIFO1_FULL |
                                     CAN_IT_RX_FIFO0_OVERRUN | CAN_IT_RX_FIFO1_OVERRUN |
                                     CAN_IT_WAKEUP | CAN_IT_SLEEP_ACK |
                                     CAN_IT_BUSOFF | CAN_IT_ERROR) != HAL_OK)
    {
        return HAL_ERROR;
    }

/* Configure Transmission process */
    TxHeader.StdId = boardConfig.canNodeId;
    TxHeader.ExtId = 0x00;
    TxHeader.RTR = CAN_RTR_DATA;
    TxHeader.IDE = CAN_ID_STD;
    TxHeader.DLC = 8;
    TxHeader.TransmitGlobalTime = DISABLE;

  /* USER CODE END CAN_Init 2 */

  return HAL_OK;

}

void HAL_CAN_MspInit(CAN_HandleTypeDef* canHandle)
{

  GPIO_InitTypeDef GPIO_InitStruct = {0};
  if(canHandle->Instance==CAN1)
  {
  /* USER CODE BEGIN CAN1_MspInit 0 */

  /* USER CODE END CAN1_MspInit 0 */
    /* CAN1 clock enable */
    __HAL_RCC_CAN1_CLK_ENABLE();

    __HAL_RCC_GPIOB_CLK_ENABLE();
    /**CAN GPIO Configuration
    PB8     ------> CAN_RX
    PB9     ------> CAN_TX
    */
    GPIO_InitStruct.Pin = GPIO_PIN_8;
    GPIO_InitStruct.Mode = GPIO_MODE_INPUT;
    GPIO_InitStruct.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(GPIOB, &GPIO_InitStruct);

    GPIO_InitStruct.Pin = GPIO_PIN_9;
    GPIO_InitStruct.Mode = GPIO_MODE_AF_PP;
    GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_HIGH;
    HAL_GPIO_Init(GPIOB, &GPIO_InitStruct);

    __HAL_AFIO_REMAP_CAN1_2();

    /* CAN1 interrupt Init */
    HAL_NVIC_SetPriority(USB_HP_CAN1_TX_IRQn, 3, 0);
    HAL_NVIC_EnableIRQ(USB_HP_CAN1_TX_IRQn);
    HAL_NVIC_SetPriority(USB_LP_CAN1_RX0_IRQn, 3, 0);
    HAL_NVIC_EnableIRQ(USB_LP_CAN1_RX0_IRQn);
    HAL_NVIC_SetPriority(CAN1_RX1_IRQn, 3, 0);
    HAL_NVIC_EnableIRQ(CAN1_RX1_IRQn);
    HAL_NVIC_SetPriority(CAN1_SCE_IRQn, 3, 0);
    HAL_NVIC_EnableIRQ(CAN1_SCE_IRQn);
  /* USER CODE BEGIN CAN1_MspInit 1 */

  /* USER CODE END CAN1_MspInit 1 */
  }
}

void HAL_CAN_MspDeInit(CAN_HandleTypeDef* canHandle)
{

  if(canHandle->Instance==CAN1)
  {
  /* USER CODE BEGIN CAN1_MspDeInit 0 */

  /* USER CODE END CAN1_MspDeInit 0 */
    /* Peripheral clock disable */
    __HAL_RCC_CAN1_CLK_DISABLE();

    /**CAN GPIO Configuration
    PB8     ------> CAN_RX
    PB9     ------> CAN_TX
    */
    HAL_GPIO_DeInit(GPIOB, GPIO_PIN_8|GPIO_PIN_9);

    /* CAN1 interrupt Deinit */
    HAL_NVIC_DisableIRQ(USB_HP_CAN1_TX_IRQn);
    HAL_NVIC_DisableIRQ(USB_LP_CAN1_RX0_IRQn);
    HAL_NVIC_DisableIRQ(CAN1_RX1_IRQn);
    HAL_NVIC_DisableIRQ(CAN1_SCE_IRQn);
  /* USER CODE BEGIN CAN1_MspDeInit 1 */

  /* USER CODE END CAN1_MspDeInit 1 */
  }
}

/* USER CODE BEGIN 1 */
HAL_StatusTypeDef CAN_Send(CAN_TxHeaderTypeDef* pHeader, uint8_t* data)
{
    HAL_StatusTypeDef status = HAL_CAN_AddTxMessage(&hcan, pHeader, data, &TxMailbox);
    if (status != HAL_OK)
    {
        /* 邮箱满或参数错误只丢弃本帧，不重建外设；主控会按轮询重新查询。 */
        canErrorCount++;
        canLastError = HAL_CAN_GetError(&hcan);
        if (HAL_CAN_GetState(&hcan) == HAL_CAN_STATE_ERROR)
            canRecoveryPending = 1U;
    }
    return status;
}

void HAL_CAN_RxFifo0MsgPendingCallback(CAN_HandleTypeDef* CanHandle)
{
    /* Get RX message */
    if (HAL_CAN_GetRxMessage(CanHandle, CAN_RX_FIFO0, &RxHeader, RxData) != HAL_OK)
    {
        canErrorCount++;
        canLastError = HAL_CAN_GetError(CanHandle);
        if (HAL_CAN_GetState(CanHandle) == HAL_CAN_STATE_ERROR)
            canRecoveryPending = 1U;
        /* 读取失败时直接释放这一帧：否则 FIFO 一直非空，接收中断无限重进，主循环被饿死。 */
        if ((CanHandle->Instance->RF0R & CAN_RF0R_FMP0) != 0U)
            SET_BIT(CanHandle->Instance->RF0R, CAN_RF0R_RFOM0);
        return;
    }

    uint8_t id = (RxHeader.StdId >> 7); // 4Bits ID & 7Bits Msg
    uint8_t cmd = RxHeader.StdId & 0x7F; // 4Bits ID & 7Bits Msg
    if (id == 0 || id == boardConfig.canNodeId)
    {
        OnCanCmd(cmd, RxData, RxHeader.DLC);
    }
}

void HAL_CAN_ErrorCallback(CAN_HandleTypeDef* CanHandle)
{
    if (CanHandle != &hcan)
        return;

    /* 只记录离线、接收溢出等事件，不在中断里触发外设重建。
       错误被动时控制器仍能正常收发，软件复位会使节点回到错误主动并放大错误。 */
    canErrorCount++;
    canLastError = HAL_CAN_GetError(CanHandle);
}

/* 主循环轮询错误状态寄存器：记录新的错误码，并在离线持续超时后标记重建。 */
static void CAN_PollErrorState(uint32_t now)
{
    const uint32_t esr = hcan.Instance->ESR;
    const uint32_t lec = esr & CAN_ESR_LEC;
    /* LEC 写 0b111 后由硬件在下次出错时覆盖，成功收发时清 0，据此识别新错误。 */
    if (lec != 0U && lec != CAN_ESR_LEC)
    {
        canErrorCount++;
        canLastError = esr;
        MODIFY_REG(hcan.Instance->ESR, CAN_ESR_LEC, CAN_ESR_LEC);
    }

    if ((esr & CAN_ESR_BOFF) == 0U)
    {
        canBusOffSinceTick = 0U;
        return;
    }
    if (canBusOffSinceTick == 0U)
    {
        canBusOffSinceTick = now ? now : 1U;
        return;
    }
    if ((now - canBusOffSinceTick) > CAN_BUSOFF_RECOVERY_MS)
        canRecoveryPending = 1U;
}

void CAN_Service(void)
{
    CanSafetyWatchdogTick();

    const uint32_t now = HAL_GetTick();
    CAN_PollErrorState(now);
    if (!canRecoveryPending)
        return;

    if ((now - canLastRecoveryTick) < 100U)
        return;
    canLastRecoveryTick = now;
    canRecoveryCount++;
    canBusOffSinceTick = 0U;

    HAL_NVIC_DisableIRQ(USB_HP_CAN1_TX_IRQn);
    HAL_NVIC_DisableIRQ(USB_LP_CAN1_RX0_IRQn);
    HAL_NVIC_DisableIRQ(CAN1_RX1_IRQn);
    HAL_NVIC_DisableIRQ(CAN1_SCE_IRQn);

    /* 不调用 HAL_CAN_DeInit：它会把 CAN_TX 引脚改成浮空输入，收发器 TXD 无上拉时可能拉成显性。
       直接用 RCC 复位外设寄存器，引脚保持复用推挽输出，再按复位状态重新初始化。 */
    __HAL_RCC_CAN1_FORCE_RESET();
    __HAL_RCC_CAN1_RELEASE_RESET();
    hcan.State = HAL_CAN_STATE_RESET;
    if (MX_CAN_Init() == HAL_OK) canRecoveryPending = 0U;
}
/* USER CODE END 1 */

/************************ (C) COPYRIGHT STMicroelectronics *****END OF FILE****/
