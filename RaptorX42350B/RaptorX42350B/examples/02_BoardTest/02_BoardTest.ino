/*
  02_BoardTest - ตรวจทุกส่วนของบอร์ดบนจอเดียว (มอเตอร์กับเซอร์โวไม่ขยับ)
  ปุ่ม A B OK = ขึ้นบนจอและมีเสียง   หมุนล้อด้วยมือ = เลขเอนโค้ดเดอร์เปลี่ยน
*/
#include <RaptorX42350B.h>

void setup() {
  Serial.begin(115200);
  BeginEASY32();
}

void loop() {
  OLED.clearDisplay();
  OLED.setTextColor(SH110X_WHITE);
  OLED.setTextSize(1);
  OLED.setCursor(0, 0);
  OLED.printf("BATT %.2fV %dS %s\n", battery(), batteryCells(), motorFault() ? "FAULT" : "ok");
  for (int i = 0; i < 12; i += 3) OLED.printf("A%-2d %4d %4d %4d\n", i, analog(i), analog(i + 1), analog(i + 2));
  OLED.printf("D8-11  %d %d %d %d\n", digital(8), digital(9), digital(10), digital(11));
  OLED.printf("KNOB %4d\n", knob());
  OLED.printf("E1 %6ld E2 %6ld\n", encoder(1), encoder(2));
  OLED.printf("E3 %6ld E4 %6ld\n", encoder(3), encoder(4));
  OLED.printf("GYRO %s\n", gyroOK() ? "ok" : "NO");
  OLED.printf("Z%6.1f Y%4d X%4d\n", ReadAngle_Z() / 10, ReadAngle_Y(), ReadAngle_X());
  OLED.printf("BTN %s %s %s\n", SW_A() ? "A" : "-", SW_B() ? "B" : "-", SW_OK() ? "OK" : "--");
  OLED.display();

  SensorF();
  led(millis() / 500 % 2);
  if (SW_A()) sound(1000, 40);
  if (SW_B()) sound(1500, 40);
  if (SW_OK()) sound(2000, 40);
  delay(50);
}
