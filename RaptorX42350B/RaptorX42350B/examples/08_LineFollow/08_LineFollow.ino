/*
  08_LineFollow - เดินตามเส้นดำด้วยเซนเซอร์ 8 ตัวเรียงกัน A0 (ซ้ายสุด) ถึง A7 (ขวาสุด)
  A = คาลิเบรต: กดแล้วเลื่อนหุ่นข้ามเส้นไปมา 4 วินาที    OK = เริ่ม / หยุด
*/
#include <RaptorX42350B.h>

#define SPEED 350
float Kp = 0.25, Kd = 2.0;

void setup() {
  BeginEASY32();
}

void loop() {
  OLED.clearDisplay();
  OLED.setTextSize(1);
  OLED.setCursor(0, 0);
  OLED.println("LINE FOLLOW\n");
  for (int i = 0; i < 8; i++) OLED.printf("%d ", Analog(i) / 100);
  OLED.printf("\n\npos %ld\n\nA = calibrate\nOK = start / stop", linePosition());
  OLED.display();
  if (SW_A()) CalibrateLine(8, 4000);
  if (!SW_OK()) return;

  beep();
  while (SW_OK()) delay(5);
  delay(500);
  float last = 0;
  while (!SW_OK()) {
    float e = linePosition();          // -1000 (เส้นอยู่ซ้าย) ... 1000 (เส้นอยู่ขวา)
    float turn = Kp * e + Kd * (e - last);
    last = e;
    MT(constrain(SPEED + turn, -SPEED, 2 * SPEED), constrain(SPEED - turn, -SPEED, 2 * SPEED));
    delay(2);
  }
  MotorShot(255);
  delay(300);
  MotorStop();
  while (SW_OK()) delay(5);
}
