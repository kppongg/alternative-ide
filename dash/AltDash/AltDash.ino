// Alternative IDE — โปรแกรมทดสอบบอร์ด (แดชบอร์ดสด)
// ส่งค่าเซนเซอร์ทุก 100 ms เป็นบรรทัด @ชื่อ=ค่า และรับคำสั่งทดสอบจาก IDE:
//   M<ch> <pow>   มอเตอร์ 1-4  -100..100      S<ch> <deg>  เซอร์โว 0-6
//   STOP  หยุดมอเตอร์          BEEP  บี๊บ         Z  ตั้งมุมไจโรเป็น 0
#include <RaptorX4.h>
#include <RaptorX4_Gyro.h>

bool hasGyro = false;
String cmd;

void handle(String c) {
  c.trim();
  if (c.length() == 0) return;
  char k = toupper(c.charAt(0));
  int sp = c.indexOf(' ');
  int ch = c.substring(1, sp < 0 ? c.length() : sp).toInt();
  int val = sp < 0 ? 0 : c.substring(sp + 1).toInt();
  if (c.equalsIgnoreCase("STOP")) ao();
  else if (c.equalsIgnoreCase("BEEP")) beep();
  else if (k == 'Z') { if (hasGyro) gyroReset(); encoderReset(0); }
  else if (k == 'M' && ch >= 1 && ch <= 4) motor(ch, constrain(val, -100, 100));
  else if (k == 'S' && ch >= 0 && ch <= 6) servo(ch, constrain(val, 0, 180));
}

void setup() {
  Serial.begin(115200);
  raptorBegin();
  hasGyro = gyroBegin();
  beep();
}

void loop() {
  while (Serial.available()) {
    char ch = Serial.read();
    if (ch == '\n' || ch == '\r') { handle(cmd); cmd = ""; }
    else if (cmd.length() < 40) cmd += ch;
  }
  static unsigned long t = 0;
  if (millis() - t < 100) { if (hasGyro) gyroUpdate(); return; }
  t = millis();
#ifdef RAPTOR_2350B
  const int PLUGS = 12;
#else
  const int PLUGS = 8;
#endif
  for (int i = 0; i < PLUGS; i++) { Serial.print("@A"); Serial.print(i); Serial.print('='); Serial.println(analog(i)); }
  for (int i = 1; i <= 4; i++) { Serial.print("@E"); Serial.print(i); Serial.print('='); Serial.println(encoder(i)); }
  Serial.print("@SW_A="); Serial.println(SW_A());
  Serial.print("@SW_B="); Serial.println(SW_B());
  Serial.print("@SW_OK="); Serial.println(SW_OK());
  Serial.print("@KNOB="); Serial.println(knob());
  Serial.print("@BATT="); Serial.println(battery(), 2);
  if (hasGyro) { Serial.print("@YAW="); Serial.println(gyroYaw(), 1); }
}
