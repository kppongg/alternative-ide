/*
  07_Gyro - ดูมุม   Z เริ่มที่ 180.0 หมุนขวา = เพิ่ม   Y เริ่มที่ 180 หัวเงย = ลด
  A = ตั้งมุมปัจจุบันเป็น 180   OK = หมุนขวา 90 องศา
*/
#include <RaptorX42350B.h>

void setup() { BeginEASY32(); }

// หมุนไปให้ถึงมุม target (หน่วย 0.1 องศา)
void turnTo(float target) {
  unsigned long t = millis();
  while (millis() - t < 2000 && gyroOK()) {
    float e = target - ReadAngle_Z();
    if (e > 1800) e -= 3600;
    if (e < -1800) e += 3600;
    if (fabsf(e) < 10) break;
    int s = constrain((int)(fabsf(e) * 0.6f), 80, 350);
    if (e > 0) sr(s);
    else sl(s);
  }
  MotorShot(255);
  delay(200);
  MotorStop();
}

void loop() {
  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.setTextSize(3);
  OLED.println(ReadAngle_Z() / 10, 1);
  OLED.setTextSize(2);
  OLED.printf("\nY %d\nX %d\n", ReadAngle_Y(), ReadAngle_X());
  OLED.setTextSize(1);
  OLED.printf("\n%s\nA = 180  OK = turn 90", gyroOK() ? "" : "NO GYRO");
  OLED.display();
  if (SW_A()) { ResetAngle_Z(); ResetAngle_Y(); ResetAngle_X(); beep(); }
  if (SW_OK()) { delay(500); turnTo(fmodf(ReadAngle_Z() + 900, 3600)); }
}
