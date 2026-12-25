#include "rx_internal.h"
#include "rx_control.h"
#include "hardware/pwm.h"
#include "hardware/pio.h"
#include "hardware/clocks.h"
#include "hardware/sync.h"
#include "pico/time.h"

static const uint8_t IN1[4] = {RX_M1_IN1, RX_M2_IN1, RX_M3_IN1, RX_M4_IN1};
static const uint8_t IN2[4] = {RX_M1_IN2, RX_M2_IN2, RX_M3_IN2, RX_M4_IN2};
static const uint8_t ENC_BASE[4] = {RX_E1_B, RX_E2_A, RX_E3_A, RX_E4_A};     // lower GPIO of each pair
static const bool ENC_BA[4] = {true, false, false, false};                    // E1 has B on the lower GPIO
static const bool RIGHT[4] = {false, true, false, true};   // right wheels: forward = OUT2+

static RxWheel wheel[4];
static RxMotorConfig conf;
static volatile bool motRev[4], encRev[4];
static volatile float voltNow[4];
static uint32_t pwmTop;
static repeating_timer_t tickTimer;
static spin_lock_t *encLock;
static int encL = 1, encR = 2;
static int64_t offL = 0, offR = 0;

// ------------------------------------------------------------------ encoders: PIO counts every edge
// Program "quadrature_encoder" from pico-examples, Copyright (c) 2023 Raspberry Pi (Trading) Ltd., BSD-3-Clause
static const uint16_t quadCode[] = {
    0x000f, 0x000e, 0x001a, 0x000f, 0x001a, 0x000f, 0x000f, 0x000e, 0x000e, 0x000f,
    0x000f, 0x001a, 0x000f, 0x001a, 0x008f, 0xe020, 0x8080, 0xa027, 0xa0e6, 0x0036,
    0xa0c2, 0x8020, 0xa0c3, 0x40e2, 0x4002, 0xa0a6, 0xa02a, 0x005c, 0xa049};
static const pio_program_t quadProgram = {.instructions = quadCode, .length = 29, .origin = 0, .pio_version = 0, .used_gpio_ranges = 0};
static PIO quadPio = pio0;

static void encBegin() {
  encLock = spin_lock_init(spin_lock_claim_unused(true));
  if (!pio_can_add_program(quadPio, &quadProgram)) quadPio = pio1;
  pio_set_gpio_base(quadPio, 0);
  pio_add_program(quadPio, &quadProgram);
  for (int i = 0; i < 4; i++) {
    uint pin = ENC_BASE[i];
    pio_sm_claim(quadPio, i);
    pio_gpio_init(quadPio, pin);
    pio_gpio_init(quadPio, pin + 1);
    gpio_pull_up(pin);
    gpio_pull_up(pin + 1);
    pio_sm_set_consecutive_pindirs(quadPio, i, pin, 2, false);
    pio_sm_config c = pio_get_default_sm_config();
    sm_config_set_wrap(&c, 15, 28);
    sm_config_set_in_pins(&c, pin);
    sm_config_set_in_shift(&c, false, false, 32);
    sm_config_set_clkdiv(&c, 1.0f);
    pio_sm_init(quadPio, i, 0, &c);
    pio_sm_exec(quadPio, i, pio_encode_set(pio_y, 0));
    pio_sm_set_enabled(quadPio, i, true);
  }
}

static int32_t __not_in_flash_func(encRead)(int i) {       // forward = +
  uint32_t s = spin_lock_blocking(encLock);
  quadPio->txf[i] = 1;
  while (pio_sm_is_rx_fifo_empty(quadPio, i)) tight_loop_contents();
  int32_t c = (int32_t)quadPio->rxf[i];
  spin_unlock(encLock, s);
  bool neg = ENC_BA[i] ^ RIGHT[i] ^ encRev[i];
  return neg ? -c : c;
}

// ------------------------------------------------------------------ motor outputs
static void setPins(int i, uint32_t a, uint32_t b) {
  pwm_set_gpio_level(IN1[i], a);
  pwm_set_gpio_level(IN2[i], b);
}

static void drive(int i, const RxDrive &d, float vbat) {
  if (d.free) { voltNow[i] = 0; setPins(i, 0, 0); return; }
  if (d.brake) { voltNow[i] = 0; setPins(i, pwmTop, pwmTop); return; }
  voltNow[i] = d.volt;
  float duty = fabsf(d.volt) / vbat;
  if (duty > 1) duty = 1;
  uint32_t low = pwmTop - (uint32_t)(duty * pwmTop);        // the rest of the time: short brake (smooth current)
  bool out1 = (d.volt > 0) ^ RIGHT[i] ^ motRev[i];
  if (out1) setPins(i, pwmTop, low);
  else setPins(i, low, pwmTop);
}

static bool tick(repeating_timer_t *) {                     // every 1 ms
  float vb = rxVbatFast();
  if (vb < 5.0f) vb = 5.0f;                                 // USB only: the drivers have no power anyway
  for (int i = 0; i < 4; i++) drive(i, wheel[i].step(conf, encRead(i), vb), vb);
  return true;
}

void rxMotorBegin() {
  pwmTop = clock_get_hz(clk_sys) / 20000;                   // 20 kHz, not audible
  uint32_t mask = 0;
  for (int i = 0; i < 4; i++) {
    uint slice = pwm_gpio_to_slice_num(IN1[i]);
    pwm_config c = pwm_get_default_config();
    pwm_config_set_clkdiv(&c, 1.0f);
    pwm_config_set_wrap(&c, pwmTop - 1);
    pwm_init(slice, &c, false);
    pwm_set_both_levels(slice, 0, 0);
    pwm_set_counter(slice, i * pwmTop / 4);                 // the four motors draw current one after another
    gpio_set_function(IN1[i], GPIO_FUNC_PWM);
    gpio_set_function(IN2[i], GPIO_FUNC_PWM);
    mask |= 1u << slice;
  }
  hw_set_bits(&pwm_hw->en, mask);

  gpio_init(RX_PIN_NFAULT);
  gpio_pull_up(RX_PIN_NFAULT);
  encBegin();
  rxMotorApplySettings();
  add_repeating_timer_us(-1000, tick, nullptr, &tickTimer);
}

static void encSync(int i) {                                // direction changed: no false speed jump
  uint32_t s = save_and_disable_interrupts();
  wheel[i].setEncoder(encRead(i));
  restore_interrupts(s);
}

void rxMotorApplySettings() {
  conf.cpr = rxSettings.cpr;
  conf.maxVolt = rxSettings.maxVolt;
  for (int i = 0; i < 4; i++) {
    motRev[i] = rxSettings.motorRev[i];
    encRev[i] = rxSettings.encRev[i];
    encSync(i);
  }
}

// ------------------------------------------------------------------ commands
static int code(int v) {
  if (v == 0) return RX_FREE;
  if (v == RX_LOCK || v == RX_FREE) return v;
  return constrain(v, -1000, 1000);
}

void Motor(int16_t M1, int16_t M2, int16_t M3, int16_t M4) {
  raptorBegin();
  uint32_t s = save_and_disable_interrupts();               // all four wheels change in the same tick
  wheel[0].cmd = code(M1);
  wheel[1].cmd = code(M2);
  wheel[2].cmd = code(M3);
  wheel[3].cmd = code(M4);
  restore_interrupts(s);
}
void motor(int16_t M1, int16_t M2, int16_t M3, int16_t M4) { Motor(M1, M2, M3, M4); }
void motor(int ch, int speed) {
  raptorBegin();
  if (ch >= 1 && ch <= 4) wheel[ch - 1].cmd = code(speed);
}
void MT(int16_t l, int16_t r) { Motor(l, r, l, r); }
void MotorStop() { Motor(0, 0, 0, 0); }
void MotorShot(int) { Motor(RX_LOCK, RX_LOCK, RX_LOCK, RX_LOCK); }
void SetupMotor() { raptorBegin(); }
void Motor5(int) {}
void Motor5(char) {}

void motorVoltage(float v) { raptorBegin(); conf.maxVolt = constrain(v, 1.0f, 12.6f); }
void motorCounts(float c) { raptorBegin(); conf.cpr = c > 0 ? c : 0; for (int i = 0; i < 4; i++) encSync(i); }
void motorRated(float rpm, float volt) {
  raptorBegin();
  if (rpm > 0 && volt > 0) { conf.ratedRpm = rpm; conf.ratedVolt = volt; }
}
void motorPID(float kp, float ki) { raptorBegin(); conf.kp = kp; conf.ki = ki; }
void motorRamp(int ms) { raptorBegin(); conf.ramp = 1000.0f / max(1, ms); }
void motorReverse(int ch, bool r) { raptorBegin(); if (ch >= 1 && ch <= 4) motRev[ch - 1] = r; }
float motorRPM(int ch) { raptorBegin(); return ch >= 1 && ch <= 4 ? wheel[ch - 1].rpm : 0; }
float motorVolt(int ch) { return ch >= 1 && ch <= 4 ? voltNow[ch - 1] : 0; }
bool motorFault() { raptorBegin(); return battery() > 5 && !gpio_get(RX_PIN_NFAULT); }
bool motorStalled(int ch) { return ch >= 1 && ch <= 4 && wheel[ch - 1].stalled; }
bool encoderFault(int ch) { return ch >= 1 && ch <= 4 && wheel[ch - 1].fault; }

void fd(int s) { MT(s, s); }
void bk(int s) { MT(-s, -s); }
void fd2(int l, int r) { MT(l, r); }
void bk2(int l, int r) { MT(-l, -r); }
void sl(int s) { MT(-s, s); }
void sr(int s) { MT(s, -s); }
void ao() { MotorShot(); }

long encoder(int ch) { raptorBegin(); return ch >= 1 && ch <= 4 ? encRead(ch - 1) : 0; }
void encoderReverse(int ch, bool r) {
  raptorBegin();
  if (ch < 1 || ch > 4) return;
  encRev[ch - 1] = r;
  encSync(ch - 1);
}
void EncoderLR(int l, int r) {
  if (l < 1 || l > 4 || r < 1 || r > 4) return;
  encL = l; encR = r;
  ResetEncoder();
}
int64_t GetEncodeL() { return encoder(encL) / 2 - offL; }
int64_t GetEncodeR() { return encoder(encR) / 2 - offR; }
int64_t GetEncodeAvg() { return (GetEncodeL() + GetEncodeR()) / 2; }
void ResetEncoder() { offL = encoder(encL) / 2; offR = encoder(encR) / 2; }
void SetEncoder() { ResetEncoder(); }
