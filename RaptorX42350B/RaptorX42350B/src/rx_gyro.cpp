/*
 * GY-BNO08X on I2C1 (GP26 / GP27), read by core 1 all the time, like GyroTask in ZEED32.
 * Uses the sh2 driver of Hillcrest / CEVA (Apache 2.0) in the folder sh2.
 */
#include "rx_internal.h"
extern "C" {
#include "sh2/sh2.h"
#include "sh2/sh2_SensorValue.h"
#include "sh2/sh2_err.h"
}
#include "hardware/sync.h"

bool core1_separate_stack = true;               // 8 KB of its own for core 1

static uint8_t addr = 0;
static volatile bool running = false, wasReset = false, core1Seen = false;
static volatile float yaw = 0, pitch = 0, roll = 0;   // degrees, chip axes
static volatile uint32_t lastData = 0, samples = 0;
static float zeroZ = 0, zeroY = 0, zeroX = 0;
static sh2_Hal_t hal;

// ------------------------------------------------------------------ sh2 <-> I2C1
static bool put(const uint8_t *d, unsigned n) {
  Wire1.beginTransmission(addr);
  Wire1.write(d, n);
  return Wire1.endTransmission() == 0;
}
static bool get(uint8_t *d, unsigned n) {
  if (Wire1.requestFrom(addr, n) != n) return false;
  for (unsigned i = 0; i < n; i++) d[i] = Wire1.read();
  return true;
}
static int halOpen(sh2_Hal_t *) {
  static const uint8_t softReset[] = {5, 0, 1, 0, 1};
  for (int i = 0; i < 5; i++) {
    if (put(softReset, 5)) { delay(300); return 0; }
    delay(30);
  }
  return -1;
}
static void halClose(sh2_Hal_t *) {}
static int halRead(sh2_Hal_t *, uint8_t *out, unsigned len, uint32_t *t) {
  const unsigned CHUNK = 128;
  uint8_t b[CHUNK];
  if (!get(b, 4)) return 0;
  unsigned size = (b[0] | b[1] << 8) & 0x7FFF;
  if (size < 4 || size > len) return 0;
  *t = micros();
  unsigned n = min(CHUNK, size);
  if (!get(b, n)) return 0;
  memcpy(out, b, n);
  unsigned have = n;
  while (have < size) {                         // every further piece starts with a new 4-byte header
    n = min(CHUNK, size - have + 4);
    if (!get(b, n)) return 0;
    memcpy(out + have, b + 4, n - 4);
    have += n - 4;
  }
  return size;
}
static int halWrite(sh2_Hal_t *, uint8_t *d, unsigned len) {
  unsigned n = min(len, 255u);
  return put(d, n) ? (int)n : 0;
}
static uint32_t halTime(sh2_Hal_t *) { return micros(); }

static void onEvent(void *, sh2_AsyncEvent_t *e) {
  if (e->eventId == SH2_RESET) wasReset = true;
}
static void onSensor(void *, sh2_SensorEvent_t *e) {
  sh2_SensorValue_t v;
  if (sh2_decodeSensorEvent(&v, e) != SH2_OK || v.sensorId != SH2_GAME_ROTATION_VECTOR) return;
  float qi = v.un.gameRotationVector.i, qj = v.un.gameRotationVector.j;
  float qk = v.un.gameRotationVector.k, qr = v.un.gameRotationVector.real;
  const float D = 180.0f / PI;
  yaw = atan2f(2 * (qr * qk + qi * qj), 1 - 2 * (qj * qj + qk * qk)) * D;
  pitch = asinf(constrain(2 * (qr * qj - qk * qi), -1.0f, 1.0f)) * D;
  roll = atan2f(2 * (qr * qi + qj * qk), 1 - 2 * (qi * qi + qj * qj)) * D;
  lastData = millis();
  samples = samples + 1;
}

static bool enable() {
  sh2_SensorConfig_t c;
  memset(&c, 0, sizeof(c));
  c.reportInterval_us = 2500;                   // 400 times a second, the most this report can do
  return sh2_setSensorConfig(SH2_GAME_ROTATION_VECTOR, &c) == SH2_OK;
}

static void service() {
  sh2_service();
  if (wasReset) { wasReset = false; enable(); }  // the gyro restarted by itself: switch the report on again
}

// Core 1. A program with its own loop1() replaces this one, then the angle commands read the gyro themselves.
void __attribute__((weak)) loop1() {
  core1Seen = true;
  if (running) { service(); sleep_us(300); }
  else sleep_ms(1);
}

static bool imuOpen(uint8_t a) {
  addr = a;
  Wire1.beginTransmission(a);
  if (Wire1.endTransmission() != 0) return false;
  hal.open = halOpen;
  hal.close = halClose;
  hal.read = halRead;
  hal.write = halWrite;
  hal.getTimeUs = halTime;
  if (sh2_open(&hal, onEvent, nullptr) != SH2_OK) return false;
  sh2_ProductIds_t id;
  memset(&id, 0, sizeof(id));
  if (sh2_getProdIds(&id) != SH2_OK) return false;
  sh2_setSensorCallback(onSensor, nullptr);
  wasReset = false;
  return enable();
}

static void poll() {
  static uint32_t t = 0;
  if (core1Seen || !running || micros() - t < 1000) return;
  t = micros();
  service();
}

bool SetupGyro() {
  raptorBegin();
  if (running) return true;
  Wire1.setSDA(RX_PIN_IMU_SDA);
  Wire1.setSCL(RX_PIN_IMU_SCL);
  Wire1.begin();
  Wire1.setClock(400000);
  Wire1.setTimeout(20, true);
  delay(100);
  bool ok = false;
  for (int i = 0; i < 3 && !ok; i++) ok = imuOpen(0x4B) || imuOpen(0x4A);
  if (!ok) {
    Serial.println("BNO08x not found!");
    OLED.clearDisplay();
    OLED.setTextColor(SH110X_WHITE);
    OLED.setCursor(0, 0);
    OLED.setTextSize(2);
    OLED.println("NO GYRO");
    OLED.setTextSize(1);
    OLED.println("\nCheck the GY-BNO08X\nmodule, then switch\noff and on.\n\nOK = go on without it");
    OLED.display();
    while (!SW_OK()) {
      sound(800, 100);
      for (int i = 0; i < 100 && !SW_OK(); i++) delay(10);
    }
    while (SW_OK()) delay(5);
    return false;
  }
  __dmb();
  running = true;                               // from here only core 1 talks to the gyro
  uint32_t t = millis();
  while (samples < 100 && millis() - t < 1500) { poll(); delay(1); }
  delay(200);
  ResetAngle_Z();
  ResetAngle_Y();
  ResetAngle_X();
  Serial.println("BNO08x connected!");
  return true;
}

bool gyroOK() { poll(); return running && samples && millis() - lastData < 100; }
float gyroRawPitch() { poll(); return pitch; }
float gyroRawRoll() { poll(); return roll; }
void gyroMount(bool s, bool y, bool x) {
  raptorBegin();
  rxSettings.swapXY = s;
  rxSettings.invertY = y;
  rxSettings.invertX = x;
  ResetAngle_Y();
  ResetAngle_X();
}

static float axisY() { float v = rxSettings.swapXY ? gyroRawRoll() : gyroRawPitch(); return rxSettings.invertY ? -v : v; }
static float axisX() { float v = rxSettings.swapXY ? gyroRawPitch() : gyroRawRoll(); return rxSettings.invertX ? -v : v; }
static float turn(float zero, float now) { return fmodf(180.0f + zero - now + 720.0f, 360.0f); }

float ReadAngle_Z() { poll(); return turn(zeroZ, yaw) * 10; }
int ReadAngle_Y() { return (int)turn(zeroY, axisY()); }
int ReadAngle_X() { return (int)turn(zeroX, axisX()); }
void ResetAngle_Z() { poll(); zeroZ = yaw; }
void ResetAngle_Y() { zeroY = axisY(); }
void ResetAngle_X() { zeroX = axisX(); }
