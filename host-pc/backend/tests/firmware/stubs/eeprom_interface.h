#pragma once
#include <cstdint>
#include <cstring>
// 记录写入 Flash 的次数（put 立即写入、commit 写入），用于检查使能期间不写 Flash。
inline int eepromCommitCount = 0;

class EEPROMClass {
public:
    EEPROMClass() : initialized(false) {}
    uint8_t read(int address) { ensure(); return buffer[address]; }
    void write(int address, uint8_t value) { ensure(); buffer[address] = value; dirty = true; }
    template<typename T> T& get(int address, T& value) {
        ensure();
        std::memcpy(&value, buffer + address, sizeof(T));
        return value;
    }
    template<typename T> const T& put(int address, const T& value) {
        ensure();
        std::memcpy(buffer + address, &value, sizeof(T));
        dirty = false;
        ++eepromCommitCount;
        return value;
    }
    void commit() { dirty = false; ++eepromCommitCount; }
private:
    void ensure() {
        if (!initialized) {
            std::memset(buffer, 0, sizeof(buffer));
            buffer[0] = 11;
            initialized = true;
        }
    }
    uint8_t buffer[1024] = {};
    bool initialized;
    bool dirty = false;
};
