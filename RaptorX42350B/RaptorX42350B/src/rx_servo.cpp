#include "rx_internal.h"
#include "hardware/pwm.h"
#include "hardware/clocks.h"

static const uint8_t PIN[6] = {RX_PIN_S1, RX_PIN_S2, RX_PIN_S3, RX_PIN_S4, RX_PIN_S5, RX_PIN_S6};
static int lo[6] = {500, 500, 500, 500, 500, 500};
static int hi[6] = {2500, 2500, 2500, 2500, 2500, 2500};
static bool on[6];
static uint32_t lastStart = 0;

void rxServoBegin() {
  uint32_t mask = 0;
  for (int i = 0; i < 6; i++) {
    gpio_init(PIN[i]);
    gpio_put(PIN[i], 0);
    gpio_set_dir(PIN[i], true);                 // LOW until the first servo() command: no jump at power-on
    uint slice = pwm_gpio_to_slice_num(PIN[i]);
    if (mask & (1u << slice)) continue;
    pwm_config c = pwm_get_default_config();
    pwm_config_set_clkdiv(&c, clock_get_hz(clk_sys) / 1000000.0f);   // 1 step = 1 us
    pwm_config_set_wrap(&c, 19999);                                  // 50 Hz
    pwm_init(slice, &c, false);
    pwm_set_both_levels(slice, 0, 0);
    pwm_set_counter(slice, (slice % 3) * 6666);                      // pairs of servos pull at different times
    mask |= 1u << slice;
  }
  hw_set_bits(&pwm_hw->en, mask);
}

void servoUs(int ch, int us) {
  raptorBegin();
  if (ch < 1 || ch > 6) return;
  ch--;
  if (!on[ch]) {                                // servos start one after another: less load on the 5 V supply
    uint32_t gone = millis() - lastStart;
    if (lastStart && gone < 150) delay(150 - gone);
    lastStart = millis() | 1;
  }
  pwm_set_gpio_level(PIN[ch], constrain(us, 400, 2600));
  if (!on[ch]) { gpio_set_function(PIN[ch], GPIO_FUNC_PWM); on[ch] = true; }
}
void servo(int ch, int degree) {
  if (ch < 1 || ch > 6) return;
  degree = constrain(degree, 0, 180);
  servoUs(ch, map(degree, 0, 180, lo[ch - 1], hi[ch - 1]));
}
void Servo(int ch, int degree) { servo(ch, degree); }
void servoRange(int ch, int minUs, int maxUs) {
  if (ch < 1 || ch > 6) return;
  lo[ch - 1] = minUs;
  hi[ch - 1] = maxUs;
}
void servoOff(int ch) {
  raptorBegin();
  if (ch < 1 || ch > 6) return;
  gpio_set_function(PIN[ch - 1], GPIO_FUNC_SIO);
  on[ch - 1] = false;
}
void SetupServo() { raptorBegin(); }
