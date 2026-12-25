/*
 * Speed control of one wheel. Runs every 1 ms. No Arduino code here, so it can be tested on a PC.
 * Works in volts, not in PWM: the wheel gets the same push from a full or a half-empty battery (2S or 3S).
 */
#ifndef RX_CONTROL_H
#define RX_CONTROL_H
#include <stdint.h>
#include <math.h>

#define RX_LOCK 2222            // MotorShot(): stop and hold the wheel
#define RX_FREE 3333            // wheel turns freely

struct RxMotorConfig {
  float cpr = 0;                // encoder counts (x4) in one wheel turn. 0 = not set, no speed control
  float ratedRpm = 1000;        // motor speed at ratedVolt, no load
  float ratedVolt = 6.0f;
  float maxVolt = 6.0f;         // most volts the motor gets (average)
  float kp = 2.0f, ki = 15.0f;  // strength of the correction
  float ramp = 25.0f;           // largest change of the command per ms (25 = 0 to 1000 in 40 ms)
};

struct RxDrive {                // answer of one step
  bool brake;                   // short brake
  bool free;                    // both outputs off
  float volt;                   // + = forward
};

class RxWheel {
 public:
  volatile int cmd = RX_FREE;   // -1000 ... 1000, RX_LOCK or RX_FREE
  volatile float rpm = 0;       // measured, + = forward
  volatile bool fault = false;  // encoder counts the wrong way: this wheel runs without speed control
  volatile bool stalled = false;

  void setEncoder(int32_t c) {
    for (int i = 0; i < 8; i++) _hist[i] = c;
    clearFault();
  }
  void clearFault() { fault = false; stalled = false; _wrong = 0; _still = 0; _i = 0; }

  RxDrive step(const RxMotorConfig &k, int32_t count, float vbat) {
    // speed over the last 8 ms
    int32_t d = count - _hist[_h];
    _hist[_h] = count;
    _h = (_h + 1) & 7;
    bool closed = k.cpr > 0 && !fault;
    rpm = k.cpr > 0 ? d * (125.0f * 60.0f) / k.cpr : 0;

    int c = cmd;
    float vmax = k.maxVolt < vbat ? k.maxVolt : vbat;
    if (c == RX_FREE) {
      _i = 0; _still = 0; _wrong = 0; _locked = false;
      _t = closed ? rpm : _t * 0.98f;          // start again from the speed the wheel still has
      return {false, true, 0};
    }
    if (c == RX_LOCK) {
      _i = 0; _still = 0; _wrong = 0;
      _t = closed ? rpm : 0;
      if (!closed || k.cpr < 300) return {true, false, 0};   // too few counts to hold a point
      if (!_locked) {
        if (fabsf(rpm) > 20) return {true, false, 0};
        _locked = true;
        _hold = count;
      }
      float turn = (_hold - count) / k.cpr;    // wheel turns away from the hold point
      if (fabsf(turn) < 0.015f) return {true, false, 0};
      return {false, false, clamp(turn * 30.0f - rpm * 0.01f, 0.6f * vmax)};
    }
    _locked = false;

    float goal = clamp((float)c, 1000);
    float dt = goal - _t;
    _t += clamp(dt, k.ramp);
    if (!closed) {
      _i = 0;
      return c == 0 ? RxDrive{true, false, 0} : RxDrive{false, false, _t * vmax / 1000.0f};
    }

    float perRpm = k.ratedVolt / k.ratedRpm;
    float err = _t - rpm;
    float p = _t * perRpm + k.kp * perRpm * err;
    float ni = _i + k.ki * perRpm * err * 0.001f;
    float v = p + ni;
    if (fabsf(v) < vmax || fabsf(ni) < fabsf(_i)) _i = ni;   // do not wind up at the limit
    v = clamp(p + _i, vmax);

    // encoder wired the other way round: speed control would run away
    if (fabsf(rpm) > 100 && rpm * v < 0 && rpm * _t < 0 && fabsf(v) > 0.4f * vmax && fabsf(rpm) > 0.95f * _lastAbs) {
      if (++_wrong > 150) fault = true;
    } else {
      _wrong = 0;
    }
    _lastAbs += (fabsf(rpm) - _lastAbs) / 32.0f;     // slow average: a wheel that slows down is not a fault

    // wheel does not turn (blocked, or encoder cable off): after 0.5 s only a weak push until it moves again
    if (d == 0 && fabsf(v) > 0.5f * vmax) { if (_still < 500) _still++; }
    else if (d != 0) _still = 0;
    stalled = _still >= 500;
    if (stalled) { _i = 0; v = clamp(v, 0.35f * vmax); }
    return {false, false, v};
  }

 private:
  static float clamp(float v, float m) { return v > m ? m : (v < -m ? -m : v); }
  int32_t _hist[8] = {0}, _hold = 0;
  int _h = 0, _wrong = 0, _still = 0;
  bool _locked = false;
  float _t = 0, _i = 0, _lastAbs = 0;
};
#endif
