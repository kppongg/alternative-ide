/*
  01_RobotSetup - ทำครั้งเดียวก่อนใช้หุ่นครั้งแรก (ค่าถูกจำไว้ในบอร์ด โปรแกรมอื่นใช้ต่อได้เลย)

  ยกหุ่นให้ล้อลอยจากพื้น ต่อแบต เปิดสวิตช์ แล้วทำตามจอ
    1) หมุนภาพจอให้ตั้งตรง
    2) มอเตอร์ทีละล้อ M1-M4: ล้อต้องหมุนไป "เดินหน้า"  ถ้ากลับด้านกด A
       ทิศเอนโค้ดเดอร์ตั้งให้เอง
    3) หมุนล้อ M1 ด้วยมือ 10 รอบ เพื่อหาจำนวนนับต่อรอบ (ทำให้คุมความเร็วเป็น RPM ได้)
    4) ไจโร: ยกหัวหุ่นขึ้น แล้วเอียงหุ่นไปทางขวา
  ปุ่ม: OK = ถูกแล้ว/ไปต่อ   A = กลับด้าน/เปลี่ยน   B = ข้าม
*/
#include <RaptorX42350B.h>

#define TURNS 10          // จำนวนรอบที่หมุนล้อด้วยมือ
#define TEST_POWER 350    // แรงที่ใช้ทดสอบล้อ (1000 = 6 V)

void page(const char *title) {
  OLED.clearDisplay();
  OLED.setTextColor(SH110X_WHITE);
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.println(title);
  OLED.setTextSize(1);
  OLED.println();
}

void release() {
  while (SW_OK() || SW_A() || SW_B()) delay(5);
  delay(40);
}

void setupScreen() {
  release();
  while (!SW_OK()) {
    page("1 SCREEN");
    OLED.println("Is this text upright?\n\nOK = yes\nA  = turn picture");
    OLED.drawRect(0, 0, 128, 128, SH110X_WHITE);
    OLED.display();
    if (SW_A()) {
      rxSettings.oledRotation = (rxSettings.oledRotation + 1) & 3;
      OLED.setRotation(rxSettings.oledRotation);
      beep();
      release();
    }
  }
  beep();
}

void setupMotors() {
  motorCounts(0);         // ช่วงนี้จ่ายเป็นแรงดันตรงๆ ยังไม่ใช้เอนโค้ดเดอร์
  if (battery() < 5) {
    release();
    page("2 MOTOR");
    OLED.println("No battery.\nMotors need the battery\nOK = skip this step");
    OLED.display();
    while (!SW_OK()) delay(5);
    beep();
    return;
  }
  for (int m = 1; m <= 4; m++) {
    release();
    while (true) {
      page("2 MOTOR");
      OLED.setTextSize(3);
      OLED.print("  M");
      OLED.println(m);
      OLED.setTextSize(1);
      OLED.println("\nWheel must turn\nFORWARD\n\nOK = right\nA  = other way\nB  = skip this wheel");
      OLED.display();
      long before = encoder(m);
      motor(m, TEST_POWER);
      delay(400);
      long moved = encoder(m) - before;
      bool skip = false, flip = false, ok = false;
      while (!skip && !flip && !ok) {
        ok = SW_OK();
        flip = SW_A();
        skip = SW_B();
        delay(5);
      }
      motor(m, 0);
      beep();
      release();
      delay(400);
      if (skip) break;
      if (flip) {         // กลับสายมอเตอร์ในโปรแกรม แล้วลองใหม่
        rxSettings.motorRev[m - 1] = !rxSettings.motorRev[m - 1];
        motorReverse(m, rxSettings.motorRev[m - 1]);
        continue;
      }
      if (labs(moved) < 10) {
        page("NO COUNT");
        OLED.print("Encoder M");
        OLED.print(m);
        OLED.println(" does not\ncount. Check the cable\n\nOK = go on");
        OLED.display();
        sound(400, 500);
        while (!SW_OK()) delay(5);
        release();
      } else if (moved < 0) {   // ล้อเดินหน้าแต่นับลง: กลับทิศเอนโค้ดเดอร์
        rxSettings.encRev[m - 1] = !rxSettings.encRev[m - 1];
        encoderReverse(m, rxSettings.encRev[m - 1]);
      }
      break;
    }
  }
}

void setupCounts() {
  MotorStop();
  release();
  long start = encoder(1);
  while (true) {
    long c = labs(encoder(1) - start);
    page("3 COUNTS");
    OLED.print("Turn wheel M1 by hand\nexactly ");
    OLED.print(TURNS);
    OLED.println(" turns\n");
    OLED.setTextSize(2);
    OLED.println(c);
    OLED.setTextSize(1);
    OLED.print("\nper turn ");
    OLED.println((float)c / TURNS, 1);
    OLED.println("\nOK = save\nA  = start again\nB  = keep old value");
    OLED.display();
    if (SW_A()) {
      start = encoder(1);
      beep();
      release();
    }
    if (SW_B()) break;
    if (SW_OK() && c >= 20 * TURNS) {
      rxSettings.cpr = (float)c / TURNS;
      break;
    }
  }
  beep();
}

float angleDiff(float a, float b) {
  float d = a - b;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

// คืนค่า: แกนที่เปลี่ยนมากกว่า (0 = pitch ของชิป, 1 = roll) และเปลี่ยนไปเท่าไร
bool tilt(const char *text, int &axis, float &change) {
  release();
  float p0 = gyroRawPitch(), r0 = gyroRawRoll();
  while (true) {
    float p = angleDiff(gyroRawPitch(), p0), r = angleDiff(gyroRawRoll(), r0);
    axis = fabsf(r) > fabsf(p);
    change = axis ? r : p;
    page("4 GYRO");
    OLED.println(text);
    OLED.println("about 30 deg, hold it\nand press OK\n");
    OLED.setTextSize(2);
    OLED.println(fabsf(change), 0);
    OLED.setTextSize(1);
    OLED.println("\nA = zero (robot flat)\nB = skip");
    OLED.display();
    if (SW_A()) {
      p0 = gyroRawPitch();
      r0 = gyroRawRoll();
      beep();
      release();
    }
    if (SW_B()) { beep(); return false; }
    if (SW_OK() && fabsf(change) > 15) { beep(); return true; }
  }
}

void setupGyroAxes() {
  if (!gyroOK()) return;
  int axis, axis2;
  float up, side;
  if (!tilt("Lift the NOSE up", axis, up)) return;
  // ให้ ReadAngle_Y() ลดลงเมื่อหัวเงยขึ้น เหมือนโปรแกรมข้ามสะพานของเดิม
  rxSettings.swapXY = axis;
  rxSettings.invertY = up < 0;
  release();
  page("4 GYRO");
  OLED.println("Put the robot flat,\nthen press OK");
  OLED.display();
  while (!SW_OK()) delay(5);
  if (tilt("Lean to the RIGHT side", axis2, side) && axis2 != axis) rxSettings.invertX = side > 0;
}

void setup() {
  Serial.begin(115200);
  BeginEASY32();
  setupScreen();
  setupMotors();
  setupCounts();
  setupGyroAxes();
  bool ok = settingsSave();
  motorCounts(rxSettings.cpr);
  gyroMount(rxSettings.swapXY, rxSettings.invertY, rxSettings.invertX);
  release();
  page(ok ? "SAVED" : "SAVE ERROR");
  OLED.print("Counts per turn ");
  OLED.println(rxSettings.cpr, 1);
  for (int m = 0; m < 4; m++) {
    OLED.print("M");
    OLED.print(m + 1);
    OLED.print(rxSettings.motorRev[m] ? " motor-  " : " motor+  ");
    OLED.println(rxSettings.encRev[m] ? "enc-" : "enc+");
  }
  OLED.println("\nHold OK: run 300 RPM\n(wheels in the air)");
  OLED.display();
  BZ(3, 100);
}

void loop() {
  bool run = SW_OK();
  if (run) MT(300, 300);
  else MotorStop();
  Serial.printf("RPM %6.0f %6.0f %6.0f %6.0f   Y %d  X %d\n", motorRPM(1), motorRPM(2), motorRPM(3), motorRPM(4),
                ReadAngle_Y(), ReadAngle_X());
  delay(100);
}
