/*
  04_Encoder - ดูระยะและความเร็วล้อ กด OK = วิ่งไป 2000 นับแล้วหยุด  A = ล้างระยะ
*/
#include <RaptorX42350B.h>

void setup() {
  BeginEASY32();
  ResetEncoder();
}

void show() {
  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.printf("L%7ld\nR%7ld\n", (long)GetEncodeL(), (long)GetEncodeR());
  OLED.setTextSize(1);
  OLED.println();
  for (int m = 1; m <= 4; m++) OLED.printf("M%d %5.0f RPM %4.1f V\n", m, motorRPM(m), motorVolt(m));
  OLED.println("\nOK = go 2000  A = zero");
  OLED.display();
}

void loop() {
  show();
  if (SW_A()) ResetEncoder();
  if (SW_OK()) {
    delay(500);
    ResetEncoder();
    unsigned long t = millis();
    while (GetEncodeAvg() < 2000 && millis() - t < 5000) MT(300, 300);
    MotorShot(255);
    delay(300);
    MotorStop();
  }
}
