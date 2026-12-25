/* Pins of the RAPTOR 2350B board. Source: Raptor2350B/gen/GPIO.md (made from the netlist). */
#ifndef RX_PINS_H
#define RX_PINS_H

// motors, DRV8876 in PWM mode: 00 free, 10 OUT1+, 01 OUT2+, 11 brake
#define RX_M1_IN1 7
#define RX_M1_IN2 6
#define RX_M2_IN1 5
#define RX_M2_IN2 4
#define RX_M3_IN1 2
#define RX_M3_IN2 3
#define RX_M4_IN1 0
#define RX_M4_IN2 1
#define RX_PIN_NFAULT 22        // low = a motor driver reports a fault

// encoders
#define RX_E1_A 15
#define RX_E1_B 14
#define RX_E2_A 12
#define RX_E2_B 13
#define RX_E3_A 10
#define RX_E3_B 11
#define RX_E4_A 8
#define RX_E4_B 9

// I2C0: ADS7828 and the Qwiic plug.  I2C1: gyro only.  Screen: own two pins, driven by PIO
#define RX_PIN_SDA 16
#define RX_PIN_SCL 17
#define RX_PIN_IMU_SDA 26
#define RX_PIN_IMU_SCL 27
#define RX_PIN_OLED_SCL 46
#define RX_PIN_OLED_SDA 47
#define RX_ADDR_ADS7828 0x48

// buttons (pressed = 0), speaker, LED
#define RX_PIN_BTN_A 23
#define RX_PIN_BTN_B 24
#define RX_PIN_BTN_OK 28
#define RX_PIN_SPEAKER 25
#define RX_PIN_LED 29

// servos
#define RX_PIN_S1 38
#define RX_PIN_S2 36
#define RX_PIN_S3 35
#define RX_PIN_S4 34
#define RX_PIN_S5 37
#define RX_PIN_S6 39

// chip ADC
#define RX_PIN_KNOB 40
#define RX_PIN_VBAT 41
#define RX_PIN_A8 42
#define RX_PIN_A9 43
#define RX_PIN_A10 44
#define RX_PIN_A11 45

// digital side of plugs A8-A11 (1 kohm in series)
#define RX_PIN_D8 18
#define RX_PIN_D9 19
#define RX_PIN_D10 20
#define RX_PIN_D11 21

#endif
