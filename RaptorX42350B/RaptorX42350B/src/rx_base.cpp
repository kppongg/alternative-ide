#include "rx_internal.h"
#include <EEPROM.h>
#include "hardware/pwm.h"
#include "hardware/clocks.h"

// ------------------------------------------------------------------ start
void raptorBegin() {
  static bool done = false;
  if (done) return;
  done = true;                                  // set first: the parts below may use other commands
  settingsLoad();
  for (int i = 0; i < 12; i++) { minValue[i] = rxSettings.sensorMin[i]; maxValue[i] = rxSettings.sensorMax[i]; }
  for (int p : {RX_PIN_BTN_A, RX_PIN_BTN_B, RX_PIN_BTN_OK}) pinMode(p, INPUT_PULLUP);
  pinMode(RX_PIN_LED, OUTPUT);
  digitalWrite(RX_PIN_LED, LOW);
  rxSoundBegin();
  rxServoBegin();
  rxSensorBegin();
  rxMotorBegin();
}

void BeginEASY32() {
  raptorBegin();
  OLED.begin(0x3C);
  OLED.setRotation(rxSettings.oledRotation);
  OLED.clearDisplay();
  OLED.setTextColor(SH110X_WHITE);
  OLED.drawRect(0, 24, 128, 72, SH110X_WHITE);
  OLED.setTextSize(2);
  OLED.setCursor(28, 34);
  OLED.print("RAPTOR");
  OLED.setCursor(34, 54);
  OLED.print("2350B");
  OLED.setTextSize(1);
  OLED.setCursor(28, 80);
  OLED.print("BATT ");
  OLED.print(battery(), 1);
  OLED.print(" V");
  OLED.display();
  SetupGyro();
  BZ(2, 100);
}
void BeginRaptor() { BeginEASY32(); }

// ------------------------------------------------------------------ speaker: hardware PWM, never left HIGH
static uint spkSlice;
void rxSoundBegin() {
  gpio_init(RX_PIN_SPEAKER);
  gpio_put(RX_PIN_SPEAKER, 0);
  gpio_set_dir(RX_PIN_SPEAKER, true);
  spkSlice = pwm_gpio_to_slice_num(RX_PIN_SPEAKER);
}
static void spkOn(int freq) {
  freq = constrain(freq, 20, 20000);
  pwm_config c = pwm_get_default_config();
  pwm_config_set_clkdiv(&c, clock_get_hz(clk_sys) / 1000000.0f);
  uint32_t period = 1000000 / freq;
  pwm_config_set_wrap(&c, period - 1);
  pwm_init(spkSlice, &c, true);
  pwm_set_gpio_level(RX_PIN_SPEAKER, period / 2);
  gpio_set_function(RX_PIN_SPEAKER, GPIO_FUNC_PWM);
}
static void spkOff() {
  gpio_put(RX_PIN_SPEAKER, 0);
  gpio_set_dir(RX_PIN_SPEAKER, true);
  gpio_set_function(RX_PIN_SPEAKER, GPIO_FUNC_SIO);
  pwm_set_enabled(spkSlice, false);
}
void sound(int freq, int ms) { raptorBegin(); spkOn(freq); delay(ms); spkOff(); }
void beep() { sound(2000, 60); }
void BZ(int num, int time) {
  for (int i = 0; i < num; i++) { sound(2000, time); delay(50); }
}

// ------------------------------------------------------------------ LED, buttons
void led(bool on) { raptorBegin(); digitalWrite(RX_PIN_LED, on); }
int SW_A() { raptorBegin(); return !digitalRead(RX_PIN_BTN_A); }
int SW_B() { raptorBegin(); return !digitalRead(RX_PIN_BTN_B); }
int SW_OK() { raptorBegin(); return !digitalRead(RX_PIN_BTN_OK); }
void SW1() { while (!SW_OK()) delay(1); delay(50); while (SW_OK()) delay(1); delay(20); }
void SW2() { while (!SW_A()) delay(1); delay(50); while (SW_A()) delay(1); delay(20); }

// ------------------------------------------------------------------ settings in flash
RxSettings rxSettings;
static const uint32_t MAGIC = 0x52583503;

static uint32_t checksum(const RxSettings &s) {
  const uint8_t *p = (const uint8_t *)&s;
  uint32_t h = 2166136261u;
  for (size_t i = 0; i < offsetof(RxSettings, check); i++) h = (h ^ p[i]) * 16777619u;
  return h;
}
static void defaults() {
  memset(&rxSettings, 0, sizeof(rxSettings));
  rxSettings.magic = MAGIC;
  rxSettings.maxVolt = 6.0f;
  for (int i = 0; i < 12; i++) rxSettings.sensorMax[i] = 4095;
}
bool settingsLoad() {
  if (EEPROM.length() < 512) EEPROM.begin(512);   // a program may have opened a larger one
  EEPROM.get(0, rxSettings);
  if (rxSettings.magic == MAGIC && rxSettings.check == checksum(rxSettings)) return true;
  defaults();
  return false;
}
bool settingsSave() {
  raptorBegin();
  MotorStop();                                  // writing flash stops the program for a moment
  delay(20);
  rxSettings.check = checksum(rxSettings);
  if (EEPROM.length() < 512) EEPROM.begin(512);   // a program may have opened a larger one
  EEPROM.put(0, rxSettings);
  return EEPROM.commit();
}
void settingsClear() { raptorBegin(); defaults(); settingsSave(); rxMotorApplySettings(); ReadValueSensorEEPROM(); }
