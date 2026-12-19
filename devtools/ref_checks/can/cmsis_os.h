#pragma once
#include <cassert>
#include <cstdint>

// 生产环境为二元信号量。重复释放即使没有超过上限，也应判为错误。
using osSemaphoreId_t = int*;
enum osStatus { osOK, osError };
inline int permits1 = 1, permits2 = 1, heartbeat = 0;
inline auto sem_can1_tx = &permits1, sem_can2_tx = &permits2;
inline void (*duringAcquire)() = nullptr;
#define osSemaphoreDef(name)
#define osSemaphore(name) nullptr
inline auto osSemaphoreNew(int, int, const void*) { return &heartbeat; }
inline uint32_t osKernelGetTickFreq() { return 1000; }
inline osStatus osSemaphoreAcquire(osSemaphoreId_t sem, uint32_t) {
    if (duringAcquire) duringAcquire();
    if (!*sem) return osError;
    --*sem;
    return osOK;
}
inline osStatus osSemaphoreRelease(osSemaphoreId_t sem) {
    assert(!*sem);
    ++*sem;
    return osOK;
}
