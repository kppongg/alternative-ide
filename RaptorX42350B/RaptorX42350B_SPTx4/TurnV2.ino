// ================= เวอร์ชัน 2: เลี้ยวพร้อมชดเชยระยะ encoder ต่อบรรทัด =================
// ใช้: BTurn2(3, 'l', 0, -100);  // (ช่อง, ทิศ, PlusEncoder, PlusTurn)
// PlusEncoder = ระยะวิ่งก่อนเข้าโค้ด, PlusTurn = ระยะตอนเลี้ยว (เลยมุม → ใส่ลบ, ไม่ถึง → ใส่บวก)

void TurnL2(int PlusTurn, int Setdegree = 90) {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - Setdegree;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  long target = (Setdegree == 90) ? ValueEncoder_TurnL : ValueEncoder_TurnL / 2;
  ResetEncoder();
  while (GetEncodeR() < target + PlusTurn) {
    Forward(saveAngle, 800);
  }
}

void TurnR2(int PlusTurn, int Setdegree = 90) {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + Setdegree;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  long target = (Setdegree == 90) ? ValueEncoder_TurnR : ValueEncoder_TurnR / 2;
  ResetEncoder();
  while (GetEncodeL() < target + PlusTurn) {
    Forward(saveAngle, 800);
  }
}

void TurnBL2(int PlusTurn, int Setdegree = 90) {
  if (saveAngle <= 0) saveAngle = 360;
  int DesiredAngle = saveAngle - Setdegree;
  if (DesiredAngle < 0) DesiredAngle += 360;
  saveAngle = DesiredAngle;

  long target = (Setdegree == 90) ? ValueEncoder_TurnBL : ValueEncoder_TurnBL / 2;
  ResetEncoder();
  while (GetEncodeL() > -(target + PlusTurn)) {
    Backward(saveAngle, 800);
  }
}

void TurnBR2(int PlusTurn, int Setdegree = 90) {
  if (saveAngle >= 360) saveAngle = 0;
  int DesiredAngle = saveAngle + Setdegree;
  if (DesiredAngle >= 360) DesiredAngle -= 360;
  saveAngle = DesiredAngle;

  long target = (Setdegree == 90) ? ValueEncoder_TurnBR : ValueEncoder_TurnBR / 2;
  ResetEncoder();
  while (GetEncodeR() > -(target + PlusTurn)) {
    Backward(saveAngle, 800);
  }
}

void FTurn2(int Box, char SpinLR, int PlusEncoder = 0, int PlusTurn = 0) {
  if (Box == 1) FFe(FTurnBox1 + PlusEncoder);
  else if (Box == 2) FFe(FTurnBox2 + PlusEncoder);
  else if (Box == 3) FFe(FTurnBox3 + PlusEncoder);
  else if (Box == 4) FFe(FTurnBox4 + PlusEncoder);
  else if (Box == 5) FFe(FTurnBox5 + PlusEncoder);

  if (SpinLR == 'l') TurnL2(PlusTurn);
  else if (SpinLR == 'r') TurnR2(PlusTurn);
  else if (SpinLR == 'L') TurnL2(PlusTurn, 45);
  else if (SpinLR == 'R') TurnR2(PlusTurn, 45);
  else MotorStop();
}

void BTurn2(int Box, char SpinLR, int PlusEncoder = 0, int PlusTurn = 0) {
  if (Box == 1) BBe(BTurnBox1 + PlusEncoder);
  else if (Box == 2) BBe(BTurnBox2 + PlusEncoder);
  else if (Box == 3) BBe(BTurnBox3 + PlusEncoder);
  else if (Box == 4) BBe(BTurnBox4 + PlusEncoder);
  else if (Box == 5) BBe(BTurnBox5 + PlusEncoder);

  if (SpinLR == 'l') TurnBL2(PlusTurn);
  else if (SpinLR == 'r') TurnBR2(PlusTurn);
  else if (SpinLR == 'L') TurnBL2(PlusTurn, 45);
  else if (SpinLR == 'R') TurnBR2(PlusTurn, 45);
  else MotorStop();
}