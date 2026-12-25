// ================= Teach (เข็นหุ่นบันทึก แล้วพิมพ์เป็นโค้ดออก Serial) =================
// เข้าโหมด: กด SW2 ค้างไว้ตอนเปิดเครื่อง (ดูบล็อกใน setup())
// SW1 = เริ่ม/จบบันทึก, swMode = บันทึก DF() (ปล่อยหน้า), SW2 = บันทึก DB() (ปล่อยหลัง)

#define TEACH_MAX 80
#define TEACH_SPEED 800       // ความเร็วที่จะพิมพ์ใส่ FFe/BBe
#define TEACH_MIN_DIST 100    // สั้นกว่านี้ถือเป็นสัญญาณรบกวน ไม่บันทึก
#define TEACH_TURN_DEG 60     // มุมที่เบี่ยงเกินนี้ถือว่าเริ่มเลี้ยว
#define TEACH_WOBBLE_DEG 12   // เบี่ยงเกินนี้เริ่มจำระยะไว้ (เผื่อเป็นการเลี้ยว)

enum { T_MOVE, T_SPINL, T_SPINR, T_DF, T_DB };
int teachType[TEACH_MAX];
long teachVal[TEACH_MAX];
int teachN = 0;

void TeachAdd(int t, long v) {
  if (teachN < TEACH_MAX) {
    teachType[teachN] = t;
    teachVal[teachN] = v;
    teachN++;
  }
}

float TeachDiff(float a, float b) {  // a - b ในช่วง -180..180
  float d = a - b;
  while (d > 180) d -= 360;
  while (d <= -180) d += 360;
  return d;
}

void TeachAddMove(long dist) {
  if (abs(dist) >= TEACH_MIN_DIST) TeachAdd(T_MOVE, dist);
}

bool TeachPressed(int pin) {  // กดแล้วรอปล่อย (IMU ยังทำงานระหว่างรอ)
  if (digitalRead(pin) == 0) {
    delay(30);
    if (digitalRead(pin) == 0) {
      while (digitalRead(pin) == 0) MPU_RUN();
      delay(30);
      return true;
    }
  }
  return false;
}

void TeachShow(float ang, long dist) {
  OLED.clearDisplay();
  OLED.setTextColor(SH110X_WHITE);
  OLED.setTextSize(2);
  OLED.setCursor(0, 0);
  OLED.println("TEACH");
  OLED.setTextSize(1);
  OLED.print("Z: ");
  OLED.println(ang, 1);
  OLED.print("Dist: ");
  OLED.println(dist);
  OLED.print("Steps: ");
  OLED.println(teachN);
  OLED.println("SW1=Stop swMode=DF");
  OLED.println("SW2=DB");
  OLED.display();
}

void TeachPrint() {
  Serial.println();
  Serial.println("//----- copy ไปวางใน SET1() -----");
  for (int i = 0; i < teachN; i++) {
    switch (teachType[i]) {
      case T_MOVE:
        if (teachVal[i] > 0) {
          Serial.print("FFe(");
          Serial.print(TEACH_SPEED);
          Serial.print(", ");
          Serial.print(teachVal[i]);
          Serial.println(");");
        } else {
          Serial.print("BBe(");
          Serial.print(TEACH_SPEED);
          Serial.print(", ");
          Serial.print(-teachVal[i]);
          Serial.println(");");
        }
        break;
      case T_SPINL: Serial.println("SpinL();"); break;
      case T_SPINR: Serial.println("SpinR();"); break;
      case T_DF: Serial.println("DF();"); break;
      case T_DB: Serial.println("DB();"); break;
    }
  }
  Serial.println("//----- จบ -----");
}

void TeachMode() {
  MotorStop();  // ปล่อยล้ออิสระ เพื่อเข็นด้วยมือ (ห้ามใช้ MotorShot)
  teachN = 0;

  // รอกด SW1 เพื่อเริ่มบันทึก (วางหุ่นที่จุดเริ่มต้นให้นิ่งก่อน)
  while (1) {
    MPU_RUN();
    TeachShow(Angle_Z / 10, 0);
    if (TeachPressed(sw1)) break;
  }
  BZ(1, 100);
  ResetAngle_Z();  // เริ่มที่มุม 180 เหมือนตอนรันจริง
  delay(200);
  MPU_RUN();
  ResetEncoder();

  float refAngle = Angle_Z / 10;  // มุมของช่วงตรงปัจจุบัน
  bool deviating = false;
  long distAtDeviation = 0;  // ระยะตอนเริ่มเบี่ยงมุม (ใช้ตัดช่วงโค้งออก)

  while (1) {
    MPU_RUN();
    float ang = Angle_Z / 10;
    long dist = GetEncodeAvg();
    float dev = TeachDiff(ang, refAngle);
    TeachShow(ang, dist);

    // ----- ปุ่ม -----
    if (TeachPressed(sw1)) {  // จบการบันทึก
      TeachAddMove(deviating ? distAtDeviation : dist);
      BZ(2, 100);
      break;
    }
    if (TeachPressed(swMode)) {  // ปล่อยหน้า
      TeachAddMove(dist);
      ResetEncoder();
      TeachAdd(T_DF, 0);
      BZ(1, 100);
      continue;
    }
    if (TeachPressed(sw2)) {  // ปล่อยหลัง
      TeachAddMove(dist);
      ResetEncoder();
      TeachAdd(T_DB, 0);
      BZ(1, 100);
      continue;
    }

    // ----- ตรวจการเลี้ยว -----
    if (fabs(dev) > TEACH_WOBBLE_DEG && !deviating) {
      deviating = true;
      distAtDeviation = dist;
    } else if (fabs(dev) <= TEACH_WOBBLE_DEG && deviating) {
      deviating = false;  // แค่แกว่ง กลับมาแนวเดิม
    }

    if (fabs(dev) > TEACH_TURN_DEG) {
      // รอให้มุมนิ่ง 300 ms
      float last = ang;
      unsigned long t = millis();
      while (millis() - t < 300) {
        MPU_RUN();
        float now = Angle_Z / 10;
        if (fabs(TeachDiff(now, last)) > 2) {
          last = now;
          t = millis();
        }
      }
      float total = TeachDiff(last, refAngle);
      int n = (int)round(total / 90.0);  // ปัดเป็นจำนวน 90 องศา

      if (n != 0) {
        TeachAddMove(distAtDeviation);  // ระยะก่อนเริ่มโค้ง
        for (int i = 0; i < abs(n); i++) {
          TeachAdd(n > 0 ? T_SPINR : T_SPINL, 0);
        }
        refAngle += n * 90;
        while (refAngle >= 360) refAngle -= 360;
        while (refAngle < 0) refAngle += 360;
        BZ(1, 100);
      } else {
        TeachAddMove(dist);  // ไม่ถึง 45° ไม่ถือว่าเลี้ยว
      }
      ResetEncoder();
      deviating = false;
      distAtDeviation = 0;
    }
  }

  TeachPrint();
  while (1) {  // ค้างไว้ให้คัดลอกจาก Serial Monitor
    OLED.clearDisplay();
    OLED.setTextColor(SH110X_WHITE);
    OLED.setTextSize(2);
    OLED.setCursor(0, 0);
    OLED.println("TEACH DONE");
    OLED.setTextSize(1);
    OLED.print("Steps: ");
    OLED.println(teachN);
    OLED.println("See Serial Monitor");
    OLED.display();
  }
}
