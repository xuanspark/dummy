#pragma once
#include <cassert>
#include <cstdint>
#include <cstring>

// 仅模拟本回归使用的 bxCAN 寄存器和事件。邮箱由用例指定，完成、中止和错误分别注入。
constexpr uint32_t CAN_ID_STD = 0, CAN_ID_EXT = 4, CAN_RTR_DATA = 0, CAN_RTR_REMOTE = 2;
constexpr uint32_t CAN_TX_MAILBOX0 = 1, CAN_TX_MAILBOX1 = 2, CAN_TX_MAILBOX2 = 4;
constexpr uint32_t CAN_TSR_TME0 = 1u << 26, CAN_TSR_TME1 = 1u << 27, CAN_TSR_TME2 = 1u << 28;
constexpr uint32_t CAN_TSR_ABRQ0 = 1u << 7, CAN_TSR_ABRQ1 = 1u << 15, CAN_TSR_ABRQ2 = 1u << 23;
constexpr uint32_t CAN_MSR_ERRI = 4;
constexpr uint32_t HAL_CAN_ERROR_EWG = 1, HAL_CAN_ERROR_EPV = 2, HAL_CAN_ERROR_ACK = 32;
constexpr uint32_t HAL_CAN_ERROR_TX_ALST0 = 0x0800, HAL_CAN_ERROR_TX_TERR0 = 0x1000;
constexpr uint32_t HAL_CAN_ERROR_TX_ALST1 = 0x2000, HAL_CAN_ERROR_TX_TERR1 = 0x4000;
constexpr uint32_t HAL_CAN_ERROR_TX_ALST2 = 0x8000, HAL_CAN_ERROR_TX_TERR2 = 0x10000;
enum HAL_StatusTypeDef { HAL_OK, HAL_ERROR };
enum { CAN_RX_FIFO0, CAN_FILTERMODE_IDMASK, CAN_FILTERSCALE_16BIT, DISABLE = 0, ENABLE };
struct CAN_FilterTypeDef {
    uint32_t FilterIdHigh, FilterIdLow, FilterMaskIdHigh, FilterMaskIdLow, FilterFIFOAssignment;
    uint32_t FilterBank, FilterMode, FilterScale, FilterActivation, SlaveStartFilterBank;
};
struct CAN_TxHeaderTypeDef { uint32_t StdId, ExtId, IDE, RTR, DLC, TransmitGlobalTime; };
using CAN_RxHeaderTypeDef = CAN_TxHeaderTypeDef;
struct CAN_TypeDef {
    uint32_t MSR, ESR, TSR;
    struct { uint32_t TIR; } sTxMailBox[3];
};
struct CAN_HandleTypeDef { CAN_TypeDef* Instance; uint32_t ErrorCode; };
inline CAN_TypeDef buses[2] = {};
inline auto CAN1 = &buses[0], CAN2 = &buses[1];
inline CAN_HandleTypeDef hcan1{CAN1, 0}, hcan2{CAN2, 0};
inline uint32_t nowMs = 1, irqMask = 0, mailbox = 0, submitted = 0;
inline bool failSubmit = false;
inline CAN_TxHeaderTypeDef lastFrame{};
inline uint32_t HAL_GetTick() { return nowMs; }
inline uint32_t __get_PRIMASK() { return irqMask; }
inline void __disable_irq() { irqMask = 1; }
inline void __set_PRIMASK(uint32_t value) { irqMask = value; }
inline HAL_StatusTypeDef HAL_CAN_ConfigFilter(CAN_HandleTypeDef*, CAN_FilterTypeDef*) { return HAL_OK; }
inline HAL_StatusTypeDef HAL_CAN_Start(CAN_HandleTypeDef*) { return HAL_OK; }
#define HAL_CAN_ActivateNotification(...) HAL_OK
inline HAL_StatusTypeDef HAL_CAN_GetRxMessage(CAN_HandleTypeDef*, uint32_t, CAN_RxHeaderTypeDef*, uint8_t*) {
    return HAL_ERROR;
}
inline HAL_StatusTypeDef HAL_CAN_AddTxMessage(CAN_HandleTypeDef* bus, CAN_TxHeaderTypeDef* header,
                                              uint8_t*, uint32_t* selected) {
    assert(irqMask && mailbox < 3);
    if (failSubmit) return HAL_ERROR;
    bus->Instance->TSR &= ~(CAN_TSR_TME0 << mailbox);
    *selected = 1u << mailbox;
    lastFrame = *header;
    ++submitted;
    return HAL_OK;
}
void HAL_CAN_TxMailbox0CompleteCallback(CAN_HandleTypeDef*);
void HAL_CAN_TxMailbox1CompleteCallback(CAN_HandleTypeDef*);
void HAL_CAN_TxMailbox2CompleteCallback(CAN_HandleTypeDef*);
void HAL_CAN_TxMailbox0AbortCallback(CAN_HandleTypeDef*);
void HAL_CAN_ErrorCallback(CAN_HandleTypeDef*);
