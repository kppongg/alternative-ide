/*
  05_Servo - หาองศาเซอร์โวด้วยลูกบิด KNOB   A / B = เปลี่ยนช่อง S1-S6   OK = เริ่ม/หยุดส่งสัญญาณ
  ต้องต่อแบต (ไฟ USB อย่างเดียวเซอร์โวไม่ทำงาน)
*/
#include <RaptorX42350B.h>

int ch = 1;
bool active = false;

void setup() { BeginEASY32(); }

void loop() {
  int degree = constrain(map(knob(), 30, 4060, 0, 180), 0, 180);
  if (SW_A() && ch > 1) { servoOff(ch); active = false; ch--; beep(); while (SW_A()) delay(5); }
  if (SW_B() && ch < 6) { servoOff(ch); active = false; ch++; beep(); while (SW_B()) delay(5); }
  if (SW_OK()) {
    active = !active;
    if (!active) servoOff(ch);
    beep();
    while (SW_OK()) delay(5);
  }
  if (active) servo(ch, degree);

  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.printf("SERVO S%d\n\n", ch);
  OLED.setTextSize(4);
  OLED.printf("%d\n", degree);
  OLED.setTextSize(1);
  OLED.printf("\n%s\nOK=on/off A/B=channel", active ? "ON" : "off");
  OLED.display();
  delay(20);
}
