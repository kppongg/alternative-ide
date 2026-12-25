#include <cmath>
float AnglePlus_Manual = 0.0;
float Calz = 0;

void Cal(float i) {
  Calz += i;
  AnglePlus_Manual = Calz * 10;
}

void CalReset() {
  Calz = 0;
  AnglePlus_Manual = 0;
}

void MPU_RUN() {
  float raw = ReadAngle_Z();
  float AnglePlus = AnglePlus_Manual;
  Angle_Z = fmod(raw + AnglePlus + 3600.0, 3600.0);
}

void FTK(int Speed, long _encode_) {
  pitch0 = ReadAngle_Y();
  while (1) {
    MPU_RUN();
    diff = ReadAngle_Y() - pitch0;
    if (diff > -3) {  //ค่า Diff เมื่อพบตะเกียบปรับได้ตามความต้องการ
      Forward(saveAngle, Speed);
    } else {
      break;
    }
  }

  ResetEncoder();
  while (1) {
    if (GetEncodeAvg() > _encode_) {
      MotorShot(255);
      delay(10);
      break;
    } else {
      Forward(saveAngle, Speed);
    }
  }
  MotorStop();
}

void BTK(int Speed, long _encode_) {
  pitch0 = ReadAngle_Y();
  while (1) {
    MPU_RUN();
    diff = ReadAngle_Y() - pitch0;
    if (diff < 2) {  //ค่า Diff เมื่อพบตะเกียบปรับได้ตามความต้องการ
      Backward(saveAngle, Speed);
    } else {
      break;
    }
  }

  ResetEncoder();
  while (1) {
    if (GetEncodeAvg() < -_encode_) {
      MotorShot(255);
      delay(10);
      break;
    } else {
      Backward(saveAngle, Speed);
    }
  }

  MotorStop();
}



void UpSlope(int PlusEncoder = 0) {
  int Min_speed_Slope = 100;
  int Max_speed_Slope = 500;
  // เฟส 1: รอจนกว่ามุมจะเงยขึ้นถึงระดับสะพาน
  FFe(100, 200);
  pitch0 = ReadAngle_Y();
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff >= -8.0) {  // ปรับ threshold ตามทิศทางจริงที่วัดได้
      if (Min_speed_Slope < Max_speed_Slope) Min_speed_Slope = Min_speed_Slope + 1;
      Forward(saveAngle, Min_speed_Slope);
    } else {
      break;
    }
  }

  // เฟส 2: รอจนมุมกลับสู่แนวราบ
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff < -3.0) {
      Forward(saveAngle, Min_speed_Slope);
    } else {
      break;
    }
  }

  FFe(200, 600 + (PlusEncoder));  //เดินเพิ่มนิดหน่อยไปกลางแผ่น
  MotorStop();
}

void DownSlope(int PlusEncoder = 0) {
  // เฟส 1: รอจนกว่ามุมจะเอียงลง
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff < 5.0) {
      Forward(saveAngle, 500);
    } else {
      break;
    }
  }

  // เฟส 2: รอจนมุมกลับสู่แนวราบ
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff > 2.0) {
      Forward(saveAngle, 400);
    } else {
      break;
    }
  }

  FFe(300, 700 + (PlusEncoder));  //เดินเพิ่มนิดหน่อยไปกลางแผ่น
  MotorStop();
}

void BUpSlope(int PlusEncoder = 0) {
  int Min_speed_Slope = 100;
  int Max_speed_Slope = 400;
  // เฟส 1: รอจนกว่ามุมจะเงยขึ้นถึงระดับสะพาน (ถอยหลัง)
  BBe(100, 200);
  pitch0 = ReadAngle_Y();
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff < 8.0) {
      if (Min_speed_Slope < Max_speed_Slope) Min_speed_Slope = Min_speed_Slope + 1;
      Backward(saveAngle, Min_speed_Slope);
    } else {
      break;
    }
  }

  // เฟส 2: รอจนมุมกลับสู่แนวราบ
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff > 2.0) {
      Backward(saveAngle, Min_speed_Slope);
    } else {
      break;
    }
  }

  BBe(200, 600 + (PlusEncoder));  //เดินเพิ่มนิดหน่อยไปกลางแผ่น
  MotorStop();
}

void BDownSlope(int PlusEncoder = 0) {
  // เฟส 1: รอจนกว่ามุมจะเอียงลง (ถอยหลัง)
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff > -5.0) {
      Backward(saveAngle, 400);
    } else {
      break;
    }
  }

  // เฟส 2: รอจนมุมกลับสู่แนวราบ
  while (1) {
    diff = ReadAngle_Y() - pitch0;
    if (diff < -2.0) {
      Backward(saveAngle, 300);
    } else {
      break;
    }
  }

  BBe(300, 400 + (PlusEncoder));  //เดินเพิ่มนิดหน่อยไปกลางแผ่น
  MotorStop();
}


int LastErrorAngle = 0;
unsigned long lastForwardCall = 0;
int LastErrorAngleBackWord = 0;
unsigned long lastBackwardCall = 0;
#define CONTROL_INTERVAL_US 1000  // 1000Hz

void ResetPID() {
  LastErrorAngle = 0;
  LastErrorAngleBackWord = 0;
}

void Forward(int DesiredAngle, int Speed) {
  unsigned long now = micros();
  MPU_RUN();
  if (now - lastForwardCall < CONTROL_INTERVAL_US) {
    yield();
    return;
  }
  lastForwardCall = now;

  saveAngle = DesiredAngle;
  lastSpeedFF = Speed;
  float Kp, Kd;
  if (Speed <= 100) Kp = 0.8, Kd = 5;
  else if (Speed <= 400) Kp = 1.5, Kd = 8.5;
  else Kp = 2.0, Kd = 15.0;

  float ErrorAngle = (DesiredAngle * 10) - Angle_Z;
  if (ErrorAngle > 1800) ErrorAngle -= 3600;
  else if (ErrorAngle <= -1800) ErrorAngle += 3600;
  float PID_ValueAngle = (Kp * ErrorAngle) + (Kd * (ErrorAngle - LastErrorAngle));
  LastErrorAngle = ErrorAngle;

  int LeftPower = Speed + PID_ValueAngle;
  int RightPower = Speed - PID_ValueAngle;
  int minPowerFF = min(200, Speed);  // กัน constrain พังเวลา Speed < 200 (โหมด creep หาเส้น/ตั้งมุม)
  LeftPower = constrain(LeftPower, minPowerFF, Speed);
  RightPower = constrain(RightPower, minPowerFF, Speed);

  Motor(LeftPower, RightPower, LeftPower, RightPower);
  // Serial.print(LeftPower);
  // Serial.print("\t");
  // Serial.println(RightPower);
  yield();
}

void Backward(int DesiredAngle, int Speed) {
  unsigned long now = micros();
  MPU_RUN();
  if (now - lastBackwardCall < CONTROL_INTERVAL_US) {
    yield();
    return;
  }
  lastBackwardCall = now;

  saveAngle = DesiredAngle;
  lastSpeedBB = Speed;
  float Kp, Kd;
  if (Speed <= 100) Kp = 0.8, Kd = 5;
  else if (Speed <= 400) Kp = 1.5, Kd = 8.5;
  else Kp = 2.0, Kd = 15.0;

  float ErrorAngle = (DesiredAngle * 10) - Angle_Z;
  if (ErrorAngle > 1800) ErrorAngle -= 3600;
  else if (ErrorAngle <= -1800) ErrorAngle += 3600;
  float PID_ValueAngle = (Kp * ErrorAngle) + (Kd * (ErrorAngle - LastErrorAngleBackWord));
  LastErrorAngleBackWord = ErrorAngle;

  int LeftPower = -(Speed - PID_ValueAngle);
  int RightPower = -(Speed + PID_ValueAngle);
  int minPowerBB = min(200, Speed);  // กัน constrain พังเวลา Speed < 200 (โหมด creep หาเส้น/ตั้งมุม)
  LeftPower = constrain(LeftPower, -Speed, -minPowerBB);
  RightPower = constrain(RightPower, -Speed, -minPowerBB);

  Motor(LeftPower, RightPower, LeftPower, RightPower);
  yield();
}


/*
  FF(speed, ENCODE, Return = ReturnValue, Speedreturn = SpeedReturn)
  - เดินหน้าด้วย speed จนครบระยะ ENCODE (แบบมี ramp เร่ง/ลดผ่าน FFe)
  - จากนั้นวิ่งต่อด้วยความเร็วต่ำ (150) จนกว่าเซ็นเซอร์หน้าคู่ในจะเจอเส้นดำ
  - หยุดกะทันหันด้วย MotorShot(255) แล้วรีเซ็ต PID
  - ถอยหลังออกจากเส้นดำจนกว่าจะเจอพื้นขาว (ก่อนเริ่มนับ encoder ถอยจริง)
  - ถอยกลับด้วยระยะ Return และความเร็ว Speedreturn (ไม่ระบุ = ใช้ค่า default จาก global ReturnValue/SpeedReturn)
  - จบด้วยการเบรกกะทันหันอีกครั้ง
*/
void FF(int speed, long ENCODE, int Return = FF_ReturnValue, int Speedreturn = FF_SpeedReturn) {
  FFe(speed, ENCODE);

  while (1) {
    if (Analog(1) > valueSen) break;
    Forward(saveAngle, lowspeed);
  }

  MotorShot(255);
  delay(10);
  ResetPID();
  while (1) {  //ถอยออกจากเส้นดำจนกว่าจะเจอพื้นขาว ค่อยเริ่มนับ encoder
    if (Analog(1) < valueSen) break;
    Backward(saveAngle, 100);
  }

  BBe(Speedreturn, Return);

  Motor5('s');
  MotorShot(255);
  delay(10);
  ResetSpeed();  // จอดที่เส้นแล้ว ออกตัวรอบถัดไปเริ่มเร่งใหม่
}

/*
  BB(speed, ENCODE, Return = BB_ReturnValue, Speedreturn = BB_SpeedReturn)
  - ถอยหลังด้วย speed จนครบระยะ ENCODE (แบบมี ramp เร่ง/ลดผ่าน BBe)
  - จากนั้นวิ่งต่อด้วยความเร็วต่ำ (150) จนกว่าเซ็นเซอร์หลังคู่ในจะเจอเส้นดำ
  - หยุดกะทันหันด้วย MotorShot(255) แล้วรีเซ็ต PID
  - เดินหน้าออกจากเส้นดำจนกว่าจะเจอพื้นขาว (ก่อนเริ่มนับ encoder เดินหน้าจริง)
  - เดินหน้ากลับด้วยระยะ Return และความเร็ว Speedreturn (ไม่ระบุ = ใช้ค่า default จาก global BB_ReturnValue/BB_SpeedReturn)
  - จบด้วยการเบรกกะทันหันอีกครั้ง
*/
void BB(int speed, long ENCODE, int Return = BB_ReturnValue, int Speedreturn = BB_SpeedReturn) {
  BBe(speed, ENCODE);

  while (1) {
    if (Analog(4) > valueSen) break;
    Backward(saveAngle, lowspeed);
  }

  MotorShot(255);
  delay(10);
  ResetPID();
  while (1) {  //ถอยออกจากเส้นดำจนกว่าจะเจอพื้นขาว ค่อยเริ่มนับ encoder
    if (Analog(4) < valueSen) break;
    Forward(saveAngle, 100);
  }

  FFe(Speedreturn, Return);

  Motor5('s');
  MotorShot(255);
  delay(10);
  ResetSpeed();  // จอดที่เส้นแล้ว ออกตัวรอบถัดไปเริ่มเร่งใหม่
}


int IntegralRotationSet4 = 0, LastErrorRotationSet4 = 0;
unsigned long lastSetAngle30Call = 0;
#define CONTROL_INTERVAL_US 1000  // 1000Hz

void SetAngle30(float kp, float kd, float ki, int minSpeed, int maxSpeed, int timeOut) {  // บังคับเข้ามุม
  long timer_Set30 = millis();
  lastSetAngle30Call = micros();
  Motor5('s');

  while (1) {
    MPU_RUN();
    unsigned long now = micros();
    if (now - lastSetAngle30Call < CONTROL_INTERVAL_US) {
      yield();  // ยังไม่ถึงจังหวะ กัน watchdog ระหว่าง busy-wait
      continue;
    }
    lastSetAngle30Call = now;


    int CurrentAngle = Angle_Z;
    int ErrorRotation = saveAngle * 10 - CurrentAngle;
    if (ErrorRotation > 1800) ErrorRotation -= 3600;
    else if (ErrorRotation < -1800) ErrorRotation += 3600;

    if (abs(ErrorRotation) < 10) {  //Error ที่ยอมรับได้
      MotorStop();
      break;
    }

    if (millis() - timer_Set30 > timeOut) break;
    IntegralRotationSet4 += ErrorRotation;
    IntegralRotationSet4 = constrain(IntegralRotationSet4, -1000, 1000);
    int DerivativeRotation = ErrorRotation - LastErrorRotationSet4;
    int PID_ValueRotation = (kp * ErrorRotation) + (ki * IntegralRotationSet4) + (kd * DerivativeRotation);
    LastErrorRotationSet4 = ErrorRotation;
    int Speed = constrain(abs(PID_ValueRotation), minSpeed, maxSpeed);
    int RightPower = (ErrorRotation > 0) ? -Speed : Speed;
    int LeftPower = -RightPower;

    Motor(LeftPower, RightPower, LeftPower, RightPower);
    yield();
  }
}

void Stop(int timeOut_Stop) {  //หยุดพร้อมเช็ทมุมให้ตรงไปด้วย ใช้แทน delay ได้
  unsigned long now = millis();
  while (millis() - now < timeOut_Stop) {
    SetAngle30(0.1, 0.1, 0.09, 80, 150, 1);
  }
}

void SetF() {  //คำสั่ง Set หน้าตรงเส้น พร้อม reset มุมใหม่ ปรับจูน Speed ตามความเหมาะสมได้เลย
  Stop(100);
  while (1) {
    int SR_L = Analog(0);
    int SR_R = Analog(2);
    if (SR_L < valueSen && SR_R < valueSen) {
      Forward(saveAngle, 150);
    } else if (SR_L >= valueSen && SR_R < valueSen) {
      MT(-120, 150);
    } else if (SR_L < valueSen && SR_R >= valueSen) {
      MT(150, -120);
    } else {
      CalReset();
      ResetAngle_Z();
      ResetAngle_Y();
      ResetAngle_X();
      break;
    }
  }
  MotorShot(255);
  delay(100);
  ResetPID();

  BBe(100, 400);

  ResetPID();
  while (1) {
    int SR_L = Analog(0);
    int SR_R = Analog(2);
    if (SR_L < valueSen && SR_R < valueSen) {
      Forward(saveAngle, 80);
    } else if (SR_L >= valueSen && SR_R < valueSen) {
      MT(2222, 120);
    } else if (SR_L < valueSen && SR_R >= valueSen) {
      MT(120, 2222);
    } else {
      CalReset();
      ResetAngle_Z();
      ResetAngle_Y();
      ResetAngle_X();
      break;
    }
  }

  saveAngle = 180;
  MotorShot(255);
  delay(10);
  MotorStop();
}


void SetB() {  //คำสั่ง Set หน้าตรงเส้น พร้อม reset มุมใหม่ ปรับจูน Speed ตามความเหมาะสมได้เลย
  Stop(100);
  while (1) {
    int SR_L = Analog(5);
    int SR_R = Analog(3);
    if (SR_L < valueSen && SR_R < valueSen) {
      Backward(saveAngle, 150);
    } else if (SR_L >= valueSen && SR_R < valueSen) {
      MT(-150, 120);
    } else if (SR_L < valueSen && SR_R >= valueSen) {
      MT(120, -150);
    } else {
      CalReset();
      ResetAngle_Z();
      ResetAngle_Y();
      ResetAngle_X();
      break;
    }
  }
  MotorShot(255);
  delay(100);
  ResetPID();

  FFe(100, 400);

  ResetPID();
  while (1) {
    int SR_L = Analog(5);
    int SR_R = Analog(3);
    if (SR_L < valueSen && SR_R < valueSen) {
      Backward(saveAngle, 80);
    } else if (SR_L >= valueSen && SR_R < valueSen) {
      MT(2222, 120);
    } else if (SR_L < valueSen && SR_R >= valueSen) {
      MT(120, 2222);
    } else {
      CalReset();
      ResetAngle_Z();
      ResetAngle_Y();
      ResetAngle_X();
      break;
    }
  }

  saveAngle = 180;
  MotorShot(255);
  delay(10);
  MotorStop();
}
