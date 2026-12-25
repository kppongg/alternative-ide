/*
 * Turns I2C bytes into a list of line states for the screen (write only, the ACK bit is ignored).
 * Two bits per state: bit 0 = pull SCL low, bit 1 = pull SDA low. Four states per I2C bit:
 *   SCL low + old SDA, SCL low + new SDA, SCL high, SCL high.   SDA therefore never moves with SCL.
 * No Arduino code here, so it can be tested on a PC.
 */
#ifndef RX_I2CWAVE_H
#define RX_I2CWAVE_H
#include <stdint.h>

class RxI2cWave {
 public:
  RxI2cWave(uint32_t *buf, int words) : _buf(buf), _max(words) {}
  void reset() { _acc = 0; _bits = 0; _n = 0; _sda = 1; }
  void start() { put(0b0000, 2); put(0b10, 1); put(0b11, 1); _sda = 0; }
  void stop() { put(_sda ? 0b01 : 0b11, 1); put(0b11, 1); put(0b10, 1); put(0b00, 1); _sda = 1; }
  void send(uint8_t v) {
    for (int i = 7; i >= 0; i--) pushBit(v >> i & 1);
    pushBit(1);                                             // ACK time: let SDA go
  }
  int finish() {                                        // lines released, last word filled up
    put(0b00, 1);
    while (_bits) put(0b00, 1);
    return _n;
  }
 private:
  void pushBit(int b) {
    uint32_t oldLow = _sda ? 0b01 : 0b11, newLow = b ? 0b01 : 0b11, high = b ? 0b00 : 0b10;
    put(oldLow | newLow << 2 | high << 4 | high << 6, 4);
    _sda = b;
  }
  void put(uint32_t v, int states) {
    _acc |= (uint64_t)v << _bits;
    _bits += states * 2;
    if (_bits >= 32) {
      if (_n < _max) _buf[_n++] = (uint32_t)_acc;
      _acc >>= 32;
      _bits -= 32;
    }
  }
  uint32_t *_buf;
  int _max, _n = 0, _bits = 0, _sda = 1;
  uint64_t _acc = 0;
};
#endif
