/*
  06_Sensor - ดูค่าเซนเซอร์  ซ้าย = ค่าดิบ 0-4095   ขวา = หลังคาลิเบรต 0 (ขาว) - 1000 (ดำ)
  กด A = คาลิเบรต A0-A5 (หน้า 3 ตัว หลัง 3 ตัว) ค่าถูกจำไว้ในบอร์ด
*/
#include <RaptorX42350B.h>

void setup() { BeginEASY32(); }

void loop() {
  if (SW_A()) CaribrateSensor();
  OLED.clearDisplay();
  OLED.setTextSize(1);
  OLED.setCursor(0, 0);
  OLED.println("     RAW   0-1000\n");
  for (int i = 0; i < 12; i++) OLED.printf("A%-3d %4d  %4d\n", i, analog(i), Analog(i));
  OLED.println("\nA = calibrate A0-A5");
  OLED.display();
}
