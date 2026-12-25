/*
  SpinL() - หมุนตัวไปทางซ้าย 90 องศา (ความเร็วปกติ)
  ขั้นตอนการทำงาน:
  1) เบรกกะทันหันแล้วหยุดนิ่ง 50ms ก่อนเริ่ม
  2) คำนวณมุมเป้าหมายใหม่ (saveAngle - 90 องศา วนรอบ 0-360)
  3) หมุนด้วยมอเตอร์สวนทางกัน (ล้อซ้าย-ขวาหมุนคนละทิศ) จนครบ ValueEncoder_SpinL
  4) เข้าสู่ PID SetAngle30 เพื่อล็อกมุมให้แม่นยำ (กันมุมเพี้ยนจากการหมุนแบบ open-loop ช่วงแรก)
  5) Cal(-0.5) ปรับแก้ค่าอ้างอิงเพิ่มเติม แล้วหยุดมอเตอร์สนิท รีเซ็ต PID ปิดท้าย
*/
void SpinL() {
  MotorShot(255);
  delay(10);
  Stop(80);

  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - 90;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  int StartSpeed = 100;
  int targetSpeed = Speed_SpinL;
  while (GetEncodeR() < ValueEncoder_SpinL) {
    if (StartSpeed < targetSpeed) StartSpeed++;
    motor(-StartSpeed, StartSpeed, -StartSpeed, StartSpeed);
  }

  MotorShot(255);
  delay(5);
  // SetAngle30(float kp, float kd, float ki, int minSpeed, int maxSpeed, int timeOut)
  SetAngle30(0.1, 0.1, 0.09, 80, 250, 500);  //เซ็ตมุม PID เพื่อเข้ามุมอย่างแม่นยำจูน min max  ,timeOut = เวลาสิ้นสุดถ้าเกินให้ออกทันทีป้องกันจอดนาน
  Cal(CalSpinL);
  MotorShot(255);
  delay(10);
  MotorStop();
  delay(10);
  ResetPID();
  ResetSpeed();
}

/*
  SpinR() - หมุนตัวไปทางขวา 90 องศา (ความเร็วปกติ) ทำงานสมมาตรกับ SpinL()
  ต่างกันตรง: มุมเป้าหมายบวก 90 แทนลบ, ทิศมอเตอร์สลับข้าง, ใช้ GetEncodeL() แทน GetEncodeR(), Cal(+0.5) แทน Cal(-0.5)
*/
void SpinR() {
  MotorShot(255);
  delay(10);
  Stop(80);

  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + 90;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  int StartSpeed = 100;
  int targetSpeed = Speed_SpinR;
  while (GetEncodeL() < ValueEncoder_SpinR) {
    if (StartSpeed < targetSpeed) StartSpeed++;
    motor(StartSpeed, -StartSpeed, StartSpeed, -StartSpeed);
  }


  MotorShot(255);
  delay(5);
  // SetAngle30(float kp, float kd, float ki, int minSpeed, int maxSpeed, int timeOut)
  SetAngle30(0.1, 0.1, 0.09, 80, 250, 500);  //เซ็ตมุม PID เพื่อเข้ามุมอย่างแม่นยำจูน min max  ,timeOut = เวลาสิ้นสุดถ้าเกินให้ออกทันทีป้องกันจอดนาน
  Cal(CalSpinR);
  MotorShot(255);
  delay(10);
  MotorStop();
  delay(10);
  ResetPID();
  ResetSpeed();
}


/*
  SpinL(int num) - หมุนตัวไปทางซ้าย 90 องศา (ความเร็วต่ำ) โครงสร้างเหมือน SpinL() ทุกอย่าง
  ต่างกันแค่ใช้ LowSpeed_SpinL/ValueEncoder_LowSpinL แทน Speed_SpinL/ValueEncoder_SpinL
  และ timeOut ของ SetAngle30 นานขึ้นเป็น 1000 (เพราะความเร็วต่ำ ใช้เวลาเข้ามุมนานกว่า)
  หมายเหตุ: overload ด้วย int num เพื่อแยกจาก SpinL() แบบไม่มี parameter — ตัว num เองไม่ได้ถูกใช้ในฟังก์ชัน (ใช้แค่แยก signature)
*/
void SpinL(int num) {
  MotorShot(255);
  delay(10);
  Stop(80);

  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - 90;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeR() < ValueEncoder_LowSpinL) {
    motor(-LowSpeed_SpinL, LowSpeed_SpinL, -LowSpeed_SpinL, LowSpeed_SpinL);
  }

  MotorShot(255);
  // delay(5);
  // SetAngle30(float kp, float kd, float ki, int minSpeed, int maxSpeed, int timeOut)
  SetAngle30(0.1, 0.1, 0.09, 80, 250, 1000);  //เซ็ตมุม PID เพื่อเข้ามุมอย่างแม่นยำจูน min max  ,timeOut = เวลาสิ้นสุดถ้าเกินให้ออกทันทีป้องกันจอดนาน
  MotorShot(255);
  delay(10);
  MotorStop();
  delay(10);
  ResetPID();
  ResetSpeed();
}

/*
  SpinR(int num) - หมุนตัวไปทางขวา 90 องศา (ความเร็วต่ำ) โครงสร้างเหมือน SpinR() ทุกอย่าง
  ต่างกันแค่ใช้ LowSpeed_SpinR/ValueEncoder_LowSpinR แทน Speed_SpinR/ValueEncoder_SpinR
  และ timeOut ของ SetAngle30 นานขึ้นเป็น 1000
  หมายเหตุ: เช่นเดียวกับ SpinL(int num) ตัว num ไม่ได้ถูกใช้ในฟังก์ชัน ใช้แค่แยก overload
*/
void SpinR(int num) {
  MotorShot(255);
  delay(10);
  Stop(80);

  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + 90;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeL() < ValueEncoder_LowSpinR) {
    motor(LowSpeed_SpinR, -LowSpeed_SpinR, LowSpeed_SpinR, -LowSpeed_SpinR);
  }

  MotorShot(255);
  delay(5);
  // SetAngle30(float kp, float kd, float ki, int minSpeed, int maxSpeed, int timeOut)
  SetAngle30(0.1, 0.1, 0.09, 80, 250, 1000);  //เซ็ตมุม PID เพื่อเข้ามุมอย่างแม่นยำจูน min max  ,timeOut = เวลาสิ้นสุดถ้าเกินให้ออกทันทีป้องกันจอดนาน
  MotorShot(255);
  delay(10);
  MotorStop();
  delay(10);
  ResetPID();
  ResetSpeed();
}



void TurnL() {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - 90;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeR() < ValueEncoder_TurnL) {  //นับระยะ Turn จาก encoder
    Forward(saveAngle, 800);
  }
}


void TurnR() {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + 90;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeL() < ValueEncoder_TurnR) {
    Forward(saveAngle, 800);
  }
}


void TurnBL() {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - 90;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeL() > -ValueEncoder_TurnBL) {
    Backward(saveAngle, 800);
  }
}

void TurnBR() {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + 90;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeR() > -ValueEncoder_TurnBR) {
    Backward(saveAngle, 800);
  }
}


void TurnL45(int Setdegree) {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - Setdegree;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeR() < (ValueEncoder_TurnL / 2)) {  //นับระยะ Turn จาก encoder
    Forward(saveAngle, 800);
  }
}


void TurnR45(int Setdegree) {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + Setdegree;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeL() < (ValueEncoder_TurnR / 2)) {
    Forward(saveAngle, 800);
  }
}

void TurnBL45(int Setdegree) {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - Setdegree;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeL() > -(ValueEncoder_TurnBL / 2)) {
    Backward(saveAngle, 800);
  }
}

void TurnBR45(int Setdegree) {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + Setdegree;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  ResetEncoder();
  while (GetEncodeR() > -(ValueEncoder_TurnBR / 2)) {
    Backward(saveAngle, 800);
  }
}

void SetAngle(int timeOut) {
  SetAngle30(0.1, 0.1, 0.09, 80, 250, timeOut);
}


void ModeTestCalSpin() {
  OLED.clearDisplay();
  OLED.setCursor(0, 0);
  OLED.println(" TEST Spin ");
  OLED.println(" ");
  OLED.print(" SW2 SATRT ");
  OLED.display();

  if (digitalRead(sw2) == 0) {
    BZ(1, 100);
    int num = 0;
    while (1) {
      MPU_RUN();
      float ZZ = Angle_Z / 10;
      OLED.clearDisplay();
      OLED.setTextColor(SH110X_WHITE);
      OLED.setCursor(0, 0);
      OLED.setTextSize(2);
      OLED.println("TEST SpinL ");
      OLED.print("Z ");
      OLED.println(ZZ, 1);
      OLED.print("Cal:");
      OLED.println(float((180 - ZZ) / num), 3);
      OLED.println("");
      OLED.println(" SW1 START");
      OLED.display();

      if (digitalRead(sw1) == 0) {
        BZ(2, 100);
        for (int i = 0; i < 4; i++) {
          SpinL();
          num = num + 1;
        }
      }

      if (digitalRead(sw2) == 0) break;
    }

    BZ(1, 100);
    num = 0;
    while (1) {
      MPU_RUN();
      float ZZ = Angle_Z / 10;
      OLED.clearDisplay();
      OLED.setTextColor(SH110X_WHITE);
      OLED.setCursor(0, 0);
      OLED.setTextSize(2);
      OLED.println("TEST SpinR ");
      OLED.print("Z ");
      OLED.println(ZZ, 1);
      OLED.print("Cal:");
      OLED.println(float((180 - ZZ) / num), 3);
      OLED.println("");
      OLED.println(" SW1 START");
      OLED.display();

      if (digitalRead(sw1) == 0) {
        BZ(2, 100);
        for (int i = 0; i < 4; i++) {
          SpinR();
          num = num + 1;
        }
      }

      if (digitalRead(sw2) == 0) break;
    }
  }
}