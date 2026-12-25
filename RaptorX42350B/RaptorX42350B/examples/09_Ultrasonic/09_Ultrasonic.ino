/*
  09_Ultrasonic - วัดระยะด้วยโมดูล HC-SR04:  Trig เสียบช่อง A10   Echo เสียบช่อง A11
*/
#include <RaptorX42350B.h>

Ultrasonic ultrasonic(GPIO_A10, GPIO_A11);

void setup() { BeginEASY32(); }

void loop() {
  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.setTextSize(3);
  OLED.printf("%u cm", ultrasonic.read());     // 0 = ไม่เจอ
  OLED.display();
  delay(60);
}
