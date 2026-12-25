// GetEncodeL() GetEncodeR() GetEncodeAvg() ResetEncoder() SetEncoder() อยู่ในไลบรารี RaptorX42350B แล้ว
// นับแบบเดียวกับของเดิม (half-quad): มอเตอร์รุ่นเดิม ระยะเดิมใช้ต่อได้

//--------------------------------------------- FFe แบบล็อค Speed เหมาะกับใช่วิ่ง Turn ต่อเนื่อง ---------------------------------------------------//
/*
  ความเร็วต่อเนื่อง: FFe/BBe(encode) เริ่มไล่ S-ramp จาก lastSpeedFF/lastSpeedBB (ความเร็วล่าสุดที่สั่งจริงใน PID) ไปหา SpeedMax
  - ไม่สั่ง ResetSpeed()  : 900 -> 900 = ไม่เร่งใหม่ / 500 -> 900 = เร่งจาก 500 / 900 -> 300 = ลดจาก 900
  - สั่ง ResetSpeed()     : lastSpeed = 0 -> ออกตัวใหม่จาก lowspeed
  - เปลี่ยนทิศ FFe <-> BBe : ความเร็วต่อเนื่องข้ามทิศ (ส่งต่อ lastSpeed ให้อีกทิศตอนจบ) ล้างเฉพาะตอนสั่ง ResetSpeed()
  - ResetSpeed() ใส่ที่ Spin, FFd, BBd, FF, BB (จุดที่ต้องจอดอยู่แล้ว)
*/
unsigned long startAccelDist = 500;  // ระยะ encoder ที่ใช้ Ramp ค่อยๆเร่ง จากความเร็วเดิมไปหา SpeedMax //  เดิม  500
int SpeedMax = 800;                  //ความเร็วดวิ่งต่อเนื่อง (มากสุด 1000RPM แต่แลกกับต้องจูนให้นิ่งเพื่อลดเวลาลงอีก)   //  เดิม  800
int SpeedBoost = 800;                 // ความเร็วสูงสุดช่วงกลางทางเมื่อวิ่งไกล (มากสุด 1000RPM) ปรับขึ้นได้ถ้าวิ่งเอียงแสดงว่ามอเตอร์ขึ้นต่อไม่ไหวแล้วต้องปรับลงให้พอดี ///  เดิม  800
unsigned long boostMinEncode = 1000;  // ระยะ encoder ขั้นต่ำที่จะเริ่มใช้ SpeedBoost
unsigned long boostDecelDist = 300;   // ระยะ encoder ท้ายทางที่ลดจาก SpeedBoost กลับมา SpeedMax

void ResetSpeed() {  // เรียกตอนจะเริ่มรอบใหม่/ออกตัวใหม่จริงๆ เพื่อให้ FFe/BBe ออกตัวจาก lowspeed อีกครั้ง
  lastSpeedFF = 0;
  lastSpeedBB = 0;
}

int SRamp(long pos, long posMax, int fromSpeed, int toSpeed) {
  if (posMax <= 0) return toSpeed;
  float x = constrain((float)pos / (float)posMax, 0.0f, 1.0f);
  float s = x * x * x * (x * (6.0f * x - 15.0f) + 10.0f);  // smootherstep: ความเร่งเริ่ม/จบที่ 0 นุ่มกว่า smoothstep
  return fromSpeed + (int)(s * (toSpeed - fromSpeed));
}

// ระยะ ramp ตามส่วนต่างความเร็ว: อัตราเร่งเท่ากับ "lowspeed -> SpeedMax ใน startAccelDist" ส่วนต่างน้อยใช้ระยะสั้นลงตามสัดส่วน
unsigned long minRampDist = 100;  // ระยะ ramp ต่ำสุด กันสั้นจนกระชาก
unsigned long RampDist(int fromSpeed, int toSpeed) {
  long span = max((long)SpeedMax - lowspeed, 1L);
  long d = (long)startAccelDist * abs(toSpeed - fromSpeed) / span;
  return constrain(d, (long)minRampDist, (long)startAccelDist);
}

// ระยะเบรกของ FFd/BBd: ระยะเบรกโตตาม v^2 (ลบส่วนของความเร็วปลายทาง) อ้างอิง decelDistRef ที่ความเร็ว decelRefSpeed
int decelRefSpeed = 800;           // ความเร็วอ้างอิงที่จูน decelDistRef ไว้
unsigned long decelDistRef = 500;  // ระยะ encoder ชลอที่ decelRefSpeed (ค่าเดิมของ FFd/BBd)
unsigned long BrakeDist(int fromSpeed, int toSpeed) {
  float ref = (float)decelRefSpeed * decelRefSpeed - (float)toSpeed * toSpeed;
  float cur = (float)fromSpeed * fromSpeed - (float)toSpeed * toSpeed;
  float k = (ref > 0) ? cur / ref : 1.0f;
  return (unsigned long)(decelDistRef * constrain(k, 0.2f, 2.0f));
}

int LongRunSpeed(long pos, long total, int fromSpeed) {
  int peak = SpeedMax;
  if (total > (long)boostMinEncode) peak = max(SpeedBoost, SpeedMax);
  long decelStart = total - (long)boostDecelDist;
  if (peak > SpeedMax && pos > decelStart) {
    return SRamp(pos - decelStart, boostDecelDist, peak, SpeedMax);
  }
  return SRamp(pos, (long)RampDist(fromSpeed, peak), fromSpeed, peak);
}

void FFe(unsigned long _encode_) {
  ResetEncoder();
  int fromSpeed = max(lastSpeedFF, lowspeed);  // ความเร็วเดิมต่อเนื่อง (ถ้าเพิ่ง Reset = lowspeed)
  while (GetEncodeAvg() < _encode_) {
    Forward(saveAngle, LongRunSpeed(GetEncodeAvg(), _encode_, fromSpeed));
  }
  lastSpeedBB = lastSpeedFF;  // ส่งความเร็วต่อให้อีกทิศ เปลี่ยนทิศแล้วยังต่อเนื่อง
  MotorStop();
}

void BBe(long _encode_) {
  ResetEncoder();
  int fromSpeed = max(lastSpeedBB, lowspeed);
  while (GetEncodeAvg() > -_encode_) {
    Backward(saveAngle, LongRunSpeed(-GetEncodeAvg(), _encode_, fromSpeed));
  }
  lastSpeedFF = lastSpeedBB;  // ส่งความเร็วต่อให้อีกทิศ เปลี่ยนทิศแล้วยังต่อเนื่อง
  MotorStop();
}

void FFd(unsigned long _encode_, int Plusencoder, int drop = 0) {
  int decelSpeed = 300;                      // ความเร็วต่ำสุดตอนชลอ (rpm)  //  เดิม 300
  unsigned long decelDist = BrakeDist(SpeedMax, decelSpeed);  // ระยะ encoder ก่อนถึงเป้าหมายที่เริ่มชลอ ปรับตาม SpeedMax อัตโนมัติ
  unsigned long minMoveDist = _encode_ / 2;  // ต้องวิ่งไป 50% ของระยะ _encode_ ก่อน ถึงจะเริ่มเช็คเซนเซอร์ กันเซนเซอร์ค้างเจอเส้นเดิมตั้งแต่ยังไม่ทันขยับ
  int lastspeed = 0;
  if (drop != 0) WF();
  ResetEncoder();
  while (1) {
    if (GetEncodeAvg() > minMoveDist && Analog(1) > valueSen) break;
    long remain = (long)_encode_ - (long)GetEncodeAvg();
    int currentSpeed;
    if (remain <= (long)decelDist) {
      currentSpeed = SRamp((long)decelDist - remain, decelDist, SpeedMax, decelSpeed);
      currentSpeed = constrain(currentSpeed, decelSpeed, SpeedMax);  
    } else {
      currentSpeed = SpeedMax;
    }
    Forward(saveAngle, currentSpeed);
    lastspeed = currentSpeed;
  }

  ResetEncoder();
  while (GetEncodeAvg() < Plusencoder) {
    Forward(saveAngle, lastspeed);
  }

  MotorShot(255);
  if (drop != 0) DF();
  ResetSpeed();
}

void BBd(unsigned long _encode_, int Plusencoder, int drop = 0) {
  int decelSpeed = 300;                      // ความเร็วต่ำสุดตอนชลอ (rpm)
  unsigned long decelDist = BrakeDist(SpeedMax, decelSpeed);  // ระยะ encoder ก่อนถึงเป้าหมายที่เริ่มชลอ ปรับตาม SpeedMax อัตโนมัติ
  unsigned long minMoveDist = _encode_ / 2;  // ต้องวิ่งไป 50% ของระยะ _encode_ ก่อน ถึงจะเริ่มเช็คเซนเซอร์ กันเซนเซอร์ค้างเจอเส้นเดิมตั้งแต่ยังไม่ทันขยับ
  int lastspeed = 0;
  WB();
  ResetEncoder();
  while (1) {
    if ((-GetEncodeAvg()) > (long)minMoveDist && Analog(4) > valueSen) break;
    long remain = (long)_encode_ - (long)(-GetEncodeAvg());
    int currentSpeed;
    if (remain <= (long)decelDist) {
      currentSpeed = SRamp((long)decelDist - remain, decelDist, SpeedMax, decelSpeed);
      currentSpeed = constrain(currentSpeed, decelSpeed, SpeedMax);  
    } else {
      currentSpeed = SpeedMax;
    }
    Backward(saveAngle, currentSpeed);
    lastspeed = currentSpeed;
  }

  ResetEncoder();
  while (GetEncodeAvg() > -Plusencoder) {
    Backward(saveAngle, lastspeed);
  }

  MotorShot(255);
  if (drop != 0) DB();
  ResetSpeed();
}

//--------------------------------------------- FFe ชลอเร่ง ชลอจอด เหมาะกับใช่วิ่ง Spin หรือต้องการจุดจอดที่แม่นยำ ---------------------------------------------------//

/*
  FFe(speed, ENCODE, minSpeedOut = lowspeed)
  - เดินหน้าครบระยะ ENCODE แล้วหยุดสนิท (MotorStop) เหมาะกับงานที่ต้องการจุดจอดแม่นยำ หรือใช้ก่อน Spin/Turn
  - แบ่งเป็น 3 ช่วง: เร่ง (15% แรก) -> คงที่ -> ชลอจอด (20% ท้าย)
  - ช่วงเร่ง: ไล่จาก minSpeed (200) ขึ้นไปหา speed
  - ช่วงชลอจอด: ไล่จาก speed ลงมาหา minSpeedOut (ปรับได้ แต่ไม่ควรต่ำกว่า 200 ไม่งั้นจะถูก constrain ดันกลับขึ้นมาที่ 200)
  - ถ้า speed ที่ใส่มาต่ำกว่า minSpeed (200) จะข้าม ramp ทั้งหมด วิ่งคงที่ตลอดทางแทน
*/
void FFe(int speed, unsigned long _encode_, int minSpeedOut = lowspeed) {
  SetAngle(500);
  ResetEncoder();
  int minSpeed = lowspeed;  
  ResetPID();

  // ถ้า speed ต่ำกว่า minSpeed ไม่ต้อง ramp เลย ใช้ speed คงที่ตลอดทาง
  if (speed < minSpeed) {
    while (GetEncodeAvg() < _encode_) {
      Forward(saveAngle, speed);
    }
    MotorStop();
    Motor5('s');
    return;  //ออกฟังก์ชั่น
  }

  unsigned long accelDist = min((unsigned long)(_encode_ * 0.15), _encode_ / 2);          //ระยะเร่ง 15% ของระยะ Encoder
  unsigned long decelDist = min((unsigned long)(_encode_ * 0.15), _encode_ - accelDist);  //ระยะชลอจอด 20% ของระยะ Encoder
  unsigned long decelStart = _encode_ - decelDist;

  while (GetEncodeAvg() < _encode_) {
    unsigned long pos = GetEncodeAvg();
    int currentSpeed;

    if (accelDist > 0 && pos < accelDist) {
      currentSpeed = SRamp(pos, accelDist, minSpeed, speed);
    } else if (decelDist > 0 && pos > decelStart) {
      currentSpeed = SRamp(pos - decelStart, decelDist, speed, minSpeedOut);
    } else {
      currentSpeed = speed;
    }
    currentSpeed = constrain(currentSpeed, minSpeed, speed);
    Forward(saveAngle, currentSpeed);
  }
  
  MotorStop();
}


/*
  BBe(speed, ENCODE, minSpeedOut = lowspeed)
  - ถอยหลังครบระยะ ENCODE แล้วหยุดสนิท (MotorStop) เหมาะกับงานที่ต้องการจุดจอดแม่นยำ หรือใช้ก่อน Spin/Turn
  - แบ่งเป็น 3 ช่วง: เร่ง (15% แรก) -> คงที่ -> ชลอจอด (25% ท้าย)
  - ช่วงเร่ง: ไล่จาก minSpeed (200) ขึ้นไปหา speed
  - ช่วงชลอจอด: ไล่จาก speed ลงมาหา minSpeedOut (ปรับได้ แต่ไม่ควรต่ำกว่า 200 ไม่งั้นจะถูก constrain ดันกลับขึ้นมาที่ 200)
  - ถ้า speed ที่ใส่มาต่ำกว่า minSpeed (200) จะข้าม ramp ทั้งหมด วิ่งคงที่ตลอดทางแทน
*/
void BBe(int speed, long _encode_, int minSpeedOut = lowspeed) {
  SetAngle(500);
  ResetEncoder();
  int minSpeed = lowspeed;  
  ResetPID();

  // ถ้า speed ต่ำกว่า minSpeed ไม่ต้อง ramp เลย ใช้ speed คงที่ตลอดทาง
  if (speed < minSpeed) {
    while (GetEncodeAvg() > -_encode_) {
      Backward(saveAngle, speed);
    }
    MotorStop();
    return;  //ออกฟังก์ชั่น
  }

  long accelDist = min((long)(_encode_ * 0.15), _encode_ / 2);          //ระยะเร่ง 15% ของระยะ Encoder
  long decelDist = min((long)(_encode_ * 0.15), _encode_ - accelDist);  //ระยะชลอจอด 25% ของระยะ Encoder
  long decelStart = _encode_ - decelDist;

  while (GetEncodeAvg() > -_encode_) {
    long pos = -GetEncodeAvg();
    int currentSpeed;

    if (accelDist > 0 && pos < accelDist) {
      currentSpeed = SRamp(pos, accelDist, minSpeed, speed);
    } else if (decelDist > 0 && pos > decelStart) {
      currentSpeed = SRamp(pos - decelStart, decelDist, speed, minSpeedOut);
    } else {
      currentSpeed = speed;
    }

    currentSpeed = constrain(currentSpeed, minSpeed, speed);
    Backward(saveAngle, currentSpeed);
  }
  MotorStop();
}
