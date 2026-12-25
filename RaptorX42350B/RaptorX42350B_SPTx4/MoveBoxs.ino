//------------------------------------------ FFe BBe Spin Box ------------------------------------//
#define FspinBox1 1800
#define FspinBox2 4000
#define FspinBox3 7000
#define FspinBox4 8800
#define FspinBox5 11100

#define BspinBox1 2000
#define BspinBox2 4100
#define BspinBox3 6300
#define BspinBox4 8500
#define BspinBox5 11000

void FSpin(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) FFe(400, FspinBox1 + PlusEncoder);
  else if (Box == 2) FFe(600, FspinBox2 + PlusEncoder);
  else if (Box == 3) FFe(700, FspinBox3 + PlusEncoder);
  else if (Box == 4) FFe(900, FspinBox4 + PlusEncoder);
  else if (Box == 5) FFe(900, FspinBox5 + PlusEncoder);

  if (SpinLR == 'l') SpinL();
  else if (SpinLR == 'r') SpinR();
  else if (SpinLR == 'L') SpinL(1);
  else if (SpinLR == 'R') SpinR(1);
  else MotorStop();
}

void BSpin(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) BBe(400, BspinBox1 + PlusEncoder);
  else if (Box == 2) BBe(600, BspinBox2 + PlusEncoder);
  else if (Box == 3) BBe(700, BspinBox3 + PlusEncoder);
  else if (Box == 4) BBe(900, BspinBox4 + PlusEncoder);
  else if (Box == 5) BBe(900, BspinBox5 + PlusEncoder);

  if (SpinLR == 'l') SpinL();
  else if (SpinLR == 'r') SpinR();
  else if (SpinLR == 'L') SpinL(1);
  else if (SpinLR == 'R') SpinR(1);
  else MotorStop();
}

//--------------------------------------------------- FF BB Spin Box -----------------------------------------------------------------------//
#define FFspinBox1 1200
#define FFspinBox2 3000
#define FFspinBox3 6000
#define FFspinBox4 7000
#define FFspinBox5 9000

#define BBspinBox1 1500
#define BBspinBox2 3500
#define BBspinBox3 5500
#define BBspinBox4 7000
#define BBspinBox5 9000

void FFSpin(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) FF(400, FFspinBox1 + PlusEncoder);
  else if (Box == 2) FF(600, FFspinBox2 + PlusEncoder);
  else if (Box == 3) FF(700, FFspinBox3 + PlusEncoder);
  else if (Box == 4) FF(900, FFspinBox4 + PlusEncoder);
  else if (Box == 5) FF(900, FFspinBox5 + PlusEncoder);

  if (SpinLR == 'l') SpinL();
  else if (SpinLR == 'r') SpinR();
  else if (SpinLR == 'L') SpinL(1);
  else if (SpinLR == 'R') SpinR(1);
  else MotorStop();
}

void BBSpin(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) BB(400, BBspinBox1 + PlusEncoder);
  else if (Box == 2) BB(600, BBspinBox2 + PlusEncoder);
  else if (Box == 3) BB(700, BBspinBox3 + PlusEncoder);
  else if (Box == 4) BB(900, BBspinBox4 + PlusEncoder);
  else if (Box == 5) BB(900, BBspinBox5 + PlusEncoder);

  if (SpinLR == 'l') SpinL();
  else if (SpinLR == 'r') SpinR();
  else if (SpinLR == 'L') SpinL(1);
  else if (SpinLR == 'R') SpinR(1);
  else MotorStop();
}

//----------------------------------------- FFe BBe Trun Box -------------------------------------//

#define FTurnBox1 800
#define FTurnBox2 3000
#define FTurnBox3 5000
#define FTurnBox4 7300
#define FTurnBox5 0

#define BTurnBox1 600
#define BTurnBox2 2700
#define BTurnBox3 5000
#define BTurnBox4 7300
#define BTurnBox5 0


void FTurn(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) FFe(FTurnBox1 + PlusEncoder);
  else if (Box == 2) FFe(FTurnBox2 + PlusEncoder);
  else if (Box == 3) FFe(FTurnBox3 + PlusEncoder);
  else if (Box == 4) FFe(FTurnBox4 + PlusEncoder);
  else if (Box == 5) FFe(FTurnBox5 + PlusEncoder);

  if (SpinLR == 'l') TurnL();
  else if (SpinLR == 'r') TurnR();
  else if (SpinLR == 'L') TurnL45();
  else if (SpinLR == 'R') TurnR45();
  else MotorStop();
}

void BTurn(int Box, char SpinLR, int PlusEncoder = 0) {
  if (Box == 1) BBe(BTurnBox1 + PlusEncoder);
  else if (Box == 2) BBe(BTurnBox2 + PlusEncoder);
  else if (Box == 3) BBe(BTurnBox3 + PlusEncoder);
  else if (Box == 4) BBe(BTurnBox4 + PlusEncoder);
  else if (Box == 5) BBe(BTurnBox5 + PlusEncoder);

  if (SpinLR == 'l') TurnBL();
  else if (SpinLR == 'r') TurnBR();
  else if (SpinLR == 'L') TurnBL45();
  else if (SpinLR == 'R') TurnBR45();
  else MotorStop();
}