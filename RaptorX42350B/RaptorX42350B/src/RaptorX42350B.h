/*
 * RaptorX42350B.h - library for the RAPTOR 2350B robot board (ALTERNATIVE ROBOTICS)
 *
 * Board: RP2350B, 4 motors with encoders (DRV8876), 6 servos, sensor plugs A0-A11, gyro GY-BNO08X,
 *        screen SH1107 128x128, buttons A / B / OK, knob, speaker, battery voltage.
 * Core : "Raspberry Pi Pico/RP2040/RP2350" by Earle Philhower.
 *        Tools > Board  : Generic RP2350      Tools > Chip Variant : RP2350B
 *        Tools > Flash Size : 2MB (no FS)
 *
 * Command names are the same as in the ZEED32 programs (BeginEASY32, Motor, servo, analog, ReadAngle_Z ...).
 * No other library is needed. Core 1 of the chip reads the gyro (loop1 is used by this library).
 */
#ifndef RAPTOR_X4_2350B_H
#define RAPTOR_X4_2350B_H

#include <Arduino.h>
#include <Wire.h>

#if !defined(PICO_RP2350)
#error "RaptorX42350B: choose Tools > Board > Generic RP2350"
#elif PICO_RP2350A
#error "RaptorX42350B: choose Tools > Chip Variant > RP2350B"
#endif

#include "rx_pins.h"
#include "rx_oled.h"

// ================================================================== names
// sensor plugs are numbers 0-11 (the core uses A0-A7 for GPIO numbers, so they are replaced here)
#define A0 0
#define A1 1
#define A2 2
#define A3 3
#define A4 4
#define A5 5
#define A6 6
#define A7 7
#define A8 8
#define A9 9
#define A10 10
#define A11 11

// GPIO of plugs A8-A11 for digital use (Ultrasonic, digitalRead)
#define GPIO_A8 RX_PIN_D8
#define GPIO_A9 RX_PIN_D9
#define GPIO_A10 RX_PIN_D10
#define GPIO_A11 RX_PIN_D11

// buttons: digitalRead(sw1) == 0 means pressed
#define sw1 RX_PIN_BTN_OK       // OK
#define sw2 RX_PIN_BTN_A        // A
#define swMode RX_PIN_BTN_B     // B
#define buzzer RX_PIN_SPEAKER   // use BZ() / sound(). Do not hold this pin HIGH

// ================================================================== start
void BeginEASY32();             // everything: motors, sensors, servos, screen, gyro
void BeginRaptor();             // the same
void raptorBegin();             // only the base (no screen, no gyro). Other commands call it by themselves

// ================================================================== motors M1-M4
// Motor(M1, M2, M3, M4): -1000 ... 1000.   0 = wheel free   2222 = stop and hold
// After RobotSetup (encoder counts known) the number is the wheel speed in RPM, held by the encoder.
// Before that it is power: 1000 = maxVolt.
void Motor(int16_t M1, int16_t M2, int16_t M3, int16_t M4);
void motor(int16_t M1, int16_t M2, int16_t M3, int16_t M4);
void motor(int ch, int speed);              // one motor
void MT(int16_t SpeedL, int16_t SpeedR);    // left pair M1 M3, right pair M2 M4
void MotorStop();                           // all wheels free
void MotorShot(int notUsed = 255);          // all wheels stop and hold
void SetupMotor();
void Motor5(int speed);                     // this board has no M5: does nothing (old programs still compile)
void Motor5(char stop);

void motorVoltage(float maxVolt);           // most volts for a motor, default 6.0
void motorCounts(float countsPerTurn);      // encoder counts (x4) per wheel turn. 0 = no speed control
void motorRated(float rpm, float volt);     // speed of the motor on the label, default 1000 RPM at 6 V
void motorPID(float kp, float ki);          // default 2, 15
void motorRamp(int ms);                     // time from 0 to 1000, default 40 ms
void motorReverse(int ch, bool reverse);
float motorRPM(int ch);                     // measured speed
float motorVolt(int ch);                    // volts given now
bool motorFault();                          // true = a driver chip reports heat, over-current or low voltage
bool motorStalled(int ch);                  // true = the wheel is told to turn and does not
bool encoderFault(int ch);                  // true = the encoder counts the wrong way

// simple drive commands, speed 0-1000
void fd(int speed);                         // forward
void bk(int speed);                         // backward
void fd2(int speedL, int speedR);
void bk2(int speedL, int speedR);
void sl(int speed);                         // spin left
void sr(int speed);                         // spin right
void ao();                                  // stop and hold

// ================================================================== encoders
long encoder(int ch);                       // raw x4 counts, forward = +
void encoderReverse(int ch, bool reverse);
// The commands below count like ZEED32 (half of x4), so old distances stay the same with the same motor
int64_t GetEncodeL();                       // M1
int64_t GetEncodeR();                       // M2
int64_t GetEncodeAvg();
void ResetEncoder();
void SetEncoder();
void EncoderLR(int left, int right);        // use other motors for left and right

// ================================================================== sensors
int analog(int ch);                         // A0-A11, 0-4095
int digital(int ch);                        // A8-A11: 0 / 1
int knob();                                 // 0-4095
void beginADC();
void SensorF();                             // print A0-A11 to Serial
extern int F_[12];
void readPrivateF_();

// calibrated values: 0 = white, 1000 = black. Kept in flash
extern int minValue[12];
extern int maxValue[12];
int Analog(int ch);
void CaribrateSensor();                     // with the screen: 1) white 2) front black A0-A2 3) back black A3-A5
void CalibrateLine(int count = 8, unsigned long ms = 4000);   // slide A0...A(count-1) over the line
void ReadValueSensorEEPROM();
void SaveValueSensorEEPROM();
long linePosition(int count = 8);           // line under a row of sensors: -1000 (at A0) ... 1000 (at the last one)

// ================================================================== servos S1-S6
void servo(int ch, int degree);             // 0-180 degrees
void Servo(int ch, int degree);             // the same
void servoUs(int ch, int us);
void servoRange(int ch, int minUs, int maxUs);   // default 500-2500
void servoOff(int ch);                      // no signal, servo is loose
void SetupServo();

// ================================================================== gyro (0.1 degree for Z)
float ReadAngle_Z();                        // 0-3600, 1800 after ResetAngle_Z(), right turn = larger
int ReadAngle_Y();                          // 0-359, 180 after ResetAngle_Y(), nose up = smaller
int ReadAngle_X();
void ResetAngle_Z();
void ResetAngle_Y();
void ResetAngle_X();
bool SetupGyro();                           // false = no gyro, and OK was pressed to go on without it
bool gyroOK();                              // true = data keeps coming
void gyroMount(bool swapXY, bool invertY, bool invertX);
float gyroRawPitch();                       // chip axes, degrees (RobotSetup uses these)
float gyroRawRoll();

// ================================================================== buttons, speaker, LED, battery
void BZ(int num, int time);
void sound(int freq, int ms);
void beep();
void led(bool on);
int SW_A();                                 // 1 = pressed
int SW_B();
int SW_OK();
void SW1();                                 // wait for a press and release of OK
void SW2();                                 // the same with A
float battery();                            // volts. Below 4 = USB only
int batteryCells();                         // 2 or 3, 0 = no battery
bool batteryLow();                          // under 3.5 V per cell

// old name for the battery reading
#define INA226_16_SAMPLES 2
struct RxBattery {
  bool begin() { return true; }
  void setAverage(int) {}
  float getBusVoltage() { return battery(); }
};
extern RxBattery INA;

// ================================================================== settings kept in flash (example 01_RobotSetup)
struct RxSettings {
  uint32_t magic;
  float cpr;                                // encoder counts per wheel turn, 0 = unknown
  float maxVolt;
  uint8_t motorRev[4], encRev[4];
  uint8_t swapXY, invertY, invertX, oledRotation;
  int16_t sensorMin[12], sensorMax[12];
  uint32_t check;
};
extern RxSettings rxSettings;
bool settingsLoad();                        // raptorBegin() does this
bool settingsSave();                        // stops the motors first
void settingsClear();

// ================================================================== ultrasonic with trig + echo
// Ultrasonic ultrasonic(GPIO_A10, GPIO_A11);   A 5 V module is safe: each plug has 1 kohm in series.
#ifndef CM
#define CM 28
#define INC 71
#endif
class Ultrasonic {
 public:
  Ultrasonic(uint8_t trig, uint8_t echo, unsigned long timeOut = 20000UL) : _trig(trig), _echo(echo), _timeout(timeOut) {}
  void setTimeout(unsigned long timeOut) { _timeout = timeOut; }
  unsigned int read(uint8_t unit = CM);     // 0 = no answer
 private:
  uint8_t _trig, _echo;
  unsigned long _timeout;
};

#endif
