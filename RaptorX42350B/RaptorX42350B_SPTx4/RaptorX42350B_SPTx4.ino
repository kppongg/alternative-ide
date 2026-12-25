/*
  RAPTOR 2350B - โปรแกรมภารกิจ SPTx4 (ย้ายมาจากหุ่น Zeed32 รุ่น 25-09-2569)
  Board: RAPTOR 2350B   หรือ Generic RP2350   Chip Variant: RP2350B   Flash Size: 2MB (no FS)

  ปุ่ม:  sw1 = OK (เริ่ม/ไปต่อ)   sw2 = A (คาลิเบรต, กดค้างตอนเปิดเครื่อง = โหมดสอน)   swMode = B
  ล้อ:   M1 ซ้ายหน้า  M2 ขวาหน้า  M3 ซ้ายหลัง  M4 ขวาหลัง
  เซนเซอร์: A0 A1 A2 = หน้า   A3 A4 A5 = หลัง   A10 A11 = อัลตราโซนิก (Trig, Echo)
  เซอร์โว: S1 = หน้า   S2 = หลัง

  ก่อนใช้ครั้งแรก: รันตัวอย่าง 01_RobotSetup แล้วกด A คาลิเบรตเซนเซอร์ จากนั้นจูนค่าด้านล่างใหม่
*/
#include <RaptorX42350B.h>

float Angle_Z, saveAngle = 180, pitch0 = 180, diff = 0.0;
unsigned long timer_start, timer_end;
float total_end;
int timer_state = 0;
int lastSpeedFF, lastSpeedBB;

void TurnL45(int Setdegree = 45);
void TurnR45(int Setdegree = 45);
void TurnBL45(int Setdegree = 45);
void TurnBR45(int Setdegree = 45);

//------------------------------------------------------------- ปรับจูนค่าตามความเหมาะสม เทคนิคดีลดเวลาการทำงาน ------------------------------------------------------------------//
#define valueSen 550  //ค่าแสงที่พื้น Sensor สามารถเจอเป็นสีดำเมื่อค่ามากกว่า valueSen ปรับตามสถานะการจริง
#define lowspeed 350  //ความเร็วต่ำสุด ระวังปรับใหม่ อาจจะได้จูนระยะใหม่เพิ่ม

int Speed_SpinL = 600, ValueEncoder_SpinL = 650;        //ความเร็ว/ระยะ encoder หมุนซ้าย โหมดปกติ (จูนตามหุ่นจริง)
int Speed_SpinR = 600, ValueEncoder_SpinR = 650;        //ความเร็ว/ระยะ encoder หมุนขวา โหมดปกติ
int LowSpeed_SpinL = 350, ValueEncoder_LowSpinL = 800;  //ความเร็ว/ระยะ encoder หมุนซ้าย โหมดความเร็วต่ำ
int LowSpeed_SpinR = 350, ValueEncoder_LowSpinR = 800;  //ความเร็ว/ระยะ encoder หมุนขวา โหมดความเร็วต่ำ
float CalSpinL = 0.0;                                   //ค่าชดเชยมุมไจโร ต่อการหมุนซ้าย 1 ครั้ง
float CalSpinR = 0.0;                                   //ค่าชดเชยมุมไจโร ต่อการหมุนขวา 1 ครั้ง

int ValueEncoder_TurnL = 1000;  //ระยะ encoder ในการ Turn ควรจูนให้ใกล้มุมที่จะเข้าเหลือระยะไว้สัก 5 องศา ไม่ควรจูนให้ตรงเลยหรือเยอะเกินไป
int ValueEncoder_TurnR = 1100;
int ValueEncoder_TurnBL = 1200;
int ValueEncoder_TurnBR = 1200;

int FF_SpeedReturn = 120, FF_ReturnValue = 450;  //ความเร็ว และ ระยะทางในการวิ่งกลับหลังเช็คเส้น FF
int BB_SpeedReturn = 120, BB_ReturnValue = 450;  //ความเร็ว และ ระยะทางในการวิ่งกลับหลังเช็คเส้น BB
//-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------//

void setup() {
  Serial.begin(115200);
  SetupMotor();
  BeginEASY32();
  SetMotorBoard();
  SetEncoder();
  ReadValueSensorEEPROM();
  notifySETUP();
  notifyBATT();
  SetServoFB();

  // กด SW2 ค้างไว้ตอนเปิดเครื่อง = เข้าโหมดสอน
  if (digitalRead(sw2) == 0) {
    BZ(2, 100);
    while (digitalRead(sw2) == 0) {}  // รอปล่อยปุ่ม ไม่งั้น SW() จะเข้าโหมดคาลิเบรต
    delay(200);
    TeachMode();                      // ไม่ออกจากฟังก์ชันนี้ (ค้างหน้า TEACH DONE)
  }

  SW();
  RUN();
  timer_end = millis();
  total_end = (timer_end - timer_start) / 1000.0;
}

void RUN() {
  //SET1();
  //SET2();
  //SET3();
  SET4();
  END();
}

void loop() {
  MotorStop();
  DisplayMonitor();
}

void SW() {
  while (1) {
    if (digitalRead(sw1) == 0) {
      BZ(1, 100);
      ResetAngle_Z();
      ResetAngle_Y();
      ResetAngle_X();
      break;
    }

    if (digitalRead(swMode) == 0) {
      BZ(1, 200);
    }

    if (digitalRead(sw2) == 0) {
      BZ(1, 200);
      CaribrateSensor();
    }

    // MotorStop();
    DisplayMonitor();
  }
  timer_state = 1;
  timer_start = millis();
}

void ST() {
  if (timer_state == 1) {
    timer_end = millis();
    total_end = (timer_end - timer_start) / 1000.0;
    timer_state = 0;
  }

  while (1) {
    if (digitalRead(sw1) == 0) {
      BZ(1, 100);
      timer_state = 1;
      timer_start = millis();
      break;
    }

    MotorShot(255);
    DisplayMonitor();
  }
  delay(200);
}


void DisplayMonitor() {
  MPU_RUN();
  Serial.print(Angle_Z);
  Serial.print("\t");
  Serial.print(analog(A0));
  Serial.print("\t");
  Serial.print(analog(A1));
  Serial.print("\t");
  Serial.print(analog(A2));
  Serial.print("\t");
  Serial.print(analog(A3));
  Serial.print("\t");
  Serial.print(analog(A4));
  Serial.print("\t");
  Serial.print(analog(A5));
  Serial.print("\t");
  Serial.print(analog(A6));
  Serial.print("\t");
  Serial.print(analog(A7));
  Serial.print("\t");
  Serial.println(total_end);


  OLED.setTextColor(SH110X_WHITE);
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.print("Z ");
  OLED.print(float(Angle_Z / 10), 1);
  OLED.setTextSize(1);  //monitor
  OLED.print(" Y ");
  OLED.println(ReadAngle_Y());
  OLED.setCursor(84, 10);
  OLED.print(" X ");
  OLED.println(ReadAngle_X());
  OLED.println("");
  OLED.print("SF ");
  OLED.print("|");
  OLED.print(Analog(A0));
  OLED.print(" ");
  OLED.print("|");
  OLED.print(Analog(A1));
  OLED.print(" ");
  OLED.print("|");
  OLED.println(Analog(A2));
  OLED.println("");
  OLED.print("SB ");
  OLED.print("|");
  OLED.print(Analog(A3));
  OLED.print(" ");
  OLED.print("|");
  OLED.print(Analog(A4));
  OLED.print(" ");
  OLED.print("|");
  OLED.println(Analog(A5));
  OLED.println("");
  OLED.print("Timer: ");
  OLED.println(total_end, 2);
  OLED.println("");
  OLED.print("Ultra: ");
  OLED.println(Ultra());
  diff = ReadAngle_Y() - pitch0;
  OLED.setCursor(72, 58);
  OLED.print("Diff:");
  OLED.println((int)diff);
  OLED.setCursor(72, 74);
  OLED.print("BATT:");
  OLED.println(INA.getBusVoltage(), 1);
  OLED.println("");
  OLED.setCursor(0, 115);
  OLED.print("EL: ");
  OLED.println(GetEncodeL());
  OLED.println("");
  OLED.setCursor(65, 115);
  OLED.print("ER: ");
  OLED.println(GetEncodeR());
  OLED.println("");


  OLED.display();
  OLED.clearDisplay();
}

void notifySETUP() {  // ยังไม่เคยทำ 01_RobotSetup: ล้อยังไม่ได้คุมความเร็วเป็น RPM
  if (rxSettings.cpr > 0) return;
  OLED.clearDisplay();
  OLED.setTextColor(SH110X_WHITE);
  OLED.setCursor(0, 0);
  OLED.setTextSize(2);
  OLED.println("NO SETUP");
  OLED.setTextSize(1);
  OLED.println("\nRun 01_RobotSetup\nfirst, or the speed\nis not in RPM.\n\nOK = go on");
  OLED.display();
  BZ(3, 100);
  SW1();
}

void notifyBATT() {
  if (batteryLow()) {
    while (1) {
      if (digitalRead(sw1) == 0) {
        BZ(1, 100);
        break;
      }

      OLED.setTextColor(SH110X_WHITE);
      OLED.setCursor(0, 0);
      OLED.setTextSize(2);
      OLED.println(" LOW BATT");
      OLED.println("");
      OLED.print(INA.getBusVoltage(), 1);
      OLED.println(" volt !");

      OLED.display();
      OLED.clearDisplay();
    }
  }
}
