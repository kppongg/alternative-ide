#include "rx_internal.h"
#include "hardware/adc.h"
#include "hardware/sync.h"

static spin_lock_t *adcLock;
volatile float rxVbat = 0;
int F_[12];
int minValue[12];
int maxValue[12];

// ADS7828 command for A0-A7 (single-ended, chip always on). The plugs are not in channel order on the board.
static const uint8_t ADS[8] = {0xE4, 0xF4, 0xB4, 0xA4, 0x84, 0x94, 0xC4, 0xD4};
static const uint8_t ADC_PIN[4] = {RX_PIN_A8, RX_PIN_A9, RX_PIN_A10, RX_PIN_A11};
static const uint8_t DIG_PIN[4] = {RX_PIN_D8, RX_PIN_D9, RX_PIN_D10, RX_PIN_D11};
static const float VBAT_K = 3.3f / 4095.0f * 5.545f;

int __not_in_flash_func(rxAdc)(int gpio) {
  uint32_t s = spin_lock_blocking(adcLock);
  adc_select_input(gpio - RX_PIN_KNOB);          // GP40 = ADC0 on the RP2350B
  int v = adc_read();
  spin_unlock(adcLock, s);
  return v;
}

// The digital side of a plug shares the wire with the analog side. Its input is switched off while not in use:
// otherwise the RP2350 leaks a little current (erratum E9) and the analog value is wrong.
static void digitalSide(int gpio, bool on) {
  gpio_disable_pulls(gpio);
  gpio_set_dir(gpio, false);
  gpio_set_input_enabled(gpio, on);
}

void rxSensorBegin() {
  adcLock = spin_lock_init(spin_lock_claim_unused(true));
  adc_init();
  for (int p : {RX_PIN_KNOB, RX_PIN_VBAT, RX_PIN_A8, RX_PIN_A9, RX_PIN_A10, RX_PIN_A11}) adc_gpio_init(p);
  for (int p : DIG_PIN) { gpio_init(p); digitalSide(p, false); }
  long sum = 0;
  for (int i = 0; i < 32; i++) sum += rxAdc(RX_PIN_VBAT);
  rxVbat = sum / 32.0f * VBAT_K;

  Wire.setSDA(RX_PIN_SDA);
  Wire.setSCL(RX_PIN_SCL);
  Wire.begin();
  Wire.setClock(400000);
  Wire.setTimeout(5, true);
}

float rxVbatFast() {
  float v = rxVbat + (rxAdc(RX_PIN_VBAT) * VBAT_K - rxVbat) / 16.0f;
  rxVbat = v;
  return v;
}

static int adsRead(uint8_t command) {
  Wire.beginTransmission(RX_ADDR_ADS7828);
  Wire.write(command);
  if (Wire.endTransmission(false) != 0) { Wire.endTransmission(true); return 0; }
  if (Wire.requestFrom(RX_ADDR_ADS7828, 2) != 2) return 0;
  int hi = Wire.read();
  return ((hi << 8) | Wire.read()) & 0x0FFF;
}

int analog(int ch) {
  raptorBegin();
  if (ch >= 0 && ch <= 7) return adsRead(ADS[ch]);
  if (ch >= 8 && ch <= 11) return rxAdc(ADC_PIN[ch - 8]);
  return 0;
}

int digital(int ch) {
  raptorBegin();
  if (ch < 8 || ch > 11) return analog(ch) > 1500;          // A0-A7 have no digital side
  int p = DIG_PIN[ch - 8];
  digitalSide(p, true);
  delayMicroseconds(2);
  int v = gpio_get(p);
  digitalSide(p, false);
  return v;
}

int knob() { raptorBegin(); return rxAdc(RX_PIN_KNOB); }
void beginADC() { raptorBegin(); }

void readPrivateF_() { for (int i = 0; i < 12; i++) F_[i] = analog(i); }
void SensorF() {
  readPrivateF_();
  for (int i = 0; i < 12; i++) { Serial.print(F_[i]); Serial.print("\t"); }
  Serial.println();
}

// ------------------------------------------------------------------ battery
RxBattery INA;
float battery() { raptorBegin(); return rxVbat; }
int batteryCells() {
  float v = battery();
  return v < 4 ? 0 : (v < 8.7f ? 2 : 3);
}
bool batteryLow() {
  int n = batteryCells();
  return n && battery() < 3.5f * n;
}

// ------------------------------------------------------------------ calibration
int Analog(int ch) {
  if (ch < 0 || ch > 11) return 0;
  raptorBegin();
  int span = maxValue[ch] - minValue[ch];                   // may be negative: sensor that reads lower on black
  if (span == 0) return 0;
  long x = (long)(analog(ch) - minValue[ch]) * 1000 / span;
  return constrain(x, 0L, 1000L);
}

void ReadValueSensorEEPROM() {
  raptorBegin();
  for (int i = 0; i < 12; i++) { minValue[i] = rxSettings.sensorMin[i]; maxValue[i] = rxSettings.sensorMax[i]; }
}
void SaveValueSensorEEPROM() {
  raptorBegin();
  for (int i = 0; i < 12; i++) { rxSettings.sensorMin[i] = minValue[i]; rxSettings.sensorMax[i] = maxValue[i]; }
  settingsSave();
}

static void row(const char *name, const int *v) {
  OLED.print(name);
  for (int i = 0; i < 3; i++) { OLED.print("|"); OLED.print(v[i]); OLED.print(" "); }
  OLED.println("\n");
}

static void saved(bool ok) {
  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.println(ok ? "***Save***" : "NOT SAVED");
  OLED.setTextSize(1);
  if (!ok) OLED.println("\nWhite and black read\nthe same. Check the\nsensor and try again.");
  OLED.display();
  BZ(ok ? 2 : 1, ok ? 100 : 600);
  delay(ok ? 500 : 2000);
}

void CaribrateSensor() {
  raptorBegin();
  MotorStop();
  BZ(2, 100);
  int now[6], lo[6], hi[6];
  static const char *title[3] = {"1) WHITE: all sensors", "2) BLACK: front A0-A2", "3) BLACK: back A3-A5"};
  for (int stage = 0; stage < 3; stage++) {
    while (SW_OK() || SW_A()) delay(5);
    delay(50);
    while (!SW_OK()) {
      for (int i = 0; i < 6; i++) now[i] = analog(i);
      OLED.clearDisplay();
      OLED.setTextColor(SH110X_WHITE);
      OLED.setTextSize(1);
      OLED.setCursor(0, 0);
      OLED.println(title[stage]);
      OLED.println("\n--Press OK to Save--\n");
      row("SF ", now);
      row("SB ", now + 3);
      if (stage > 0) { OLED.println("white was"); row("SF ", lo); row("SB ", lo + 3); }
      OLED.display();
    }
    long sum[6] = {0};
    for (int n = 0; n < 16; n++) for (int i = 0; i < 6; i++) sum[i] += analog(i);
    for (int i = 0; i < 6; i++) {
      if (stage == 0) lo[i] = sum[i] / 16;
      else if (i / 3 == stage - 1) hi[i] = sum[i] / 16;
    }
    BZ(2, 100);
  }
  while (SW_OK()) delay(5);
  bool ok = true;
  for (int i = 0; i < 6; i++) if (abs(hi[i] - lo[i]) < 100) ok = false;
  if (ok) {
    for (int i = 0; i < 6; i++) { minValue[i] = lo[i]; maxValue[i] = hi[i]; }
    SaveValueSensorEEPROM();
  }
  saved(ok);
}

void CalibrateLine(int count, unsigned long ms) {
  raptorBegin();
  count = constrain(count, 1, 12);
  int lo[12], hi[12];
  for (int i = 0; i < 12; i++) { lo[i] = 4095; hi[i] = 0; }
  unsigned long t = millis();
  while (millis() - t < ms)
    for (int i = 0; i < count; i++) {
      int v = analog(i);
      lo[i] = min(lo[i], v);
      hi[i] = max(hi[i], v);
    }
  bool ok = true;
  for (int i = 0; i < count; i++) if (hi[i] - lo[i] < 100) ok = false;
  MotorStop();
  if (ok) {
    for (int i = 0; i < count; i++) { minValue[i] = lo[i]; maxValue[i] = hi[i]; }
    SaveValueSensorEEPROM();
  }
  saved(ok);
}

long linePosition(int count) {
  static long last = 0;
  count = constrain(count, 2, 12);
  long sum = 0, w = 0;
  bool seen = false;
  for (int i = 0; i < count; i++) {
    int v = Analog(i);
    if (v > 400) seen = true;
    if (v > 80) { sum += v; w += (long)v * i; }
  }
  if (!seen) return last < 0 ? -1000 : 1000;                // line lost: go on to the side it was last seen
  return last = w * 2000 / (sum * (count - 1)) - 1000;
}

// ------------------------------------------------------------------ ultrasonic
unsigned int Ultrasonic::read(uint8_t unit) {
  raptorBegin();
  gpio_set_input_enabled(_trig, true);
  pinMode(_trig, OUTPUT);
  pinMode(_echo, INPUT);
  gpio_set_input_enabled(_echo, true);
  digitalWrite(_trig, LOW);
  delayMicroseconds(2);
  digitalWrite(_trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(_trig, LOW);
  unsigned long t = pulseIn(_echo, HIGH, _timeout);
  return t / unit / 2;
}
