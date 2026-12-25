#define BeginF 110  //องศาเริ่มต้น หน้า
#define BeginB 165  //องศาเริ่มต้น หลัง

#define waitF 110  //องศาเตรียมปล่อย (เพื่อการปล่อยแบบนิ่มยื่นลูกบาศก์ไปรอด้านหน้าแต่ไม่ให้ตก) หน้า
#define waitB 165  //องศาเตรียมปล่อย (เพื่อการปล่อยแบบนิ่มยื่นลูกบาศก์ไปรอด้านหน้าแต่ไม่ให้ตก) หลัง

#define DropF 33  //องศาปล่อยลูกบาศก์ หน้า
#define DropB 74  //องศาปล่อยลูกบาศก์ หลัง

void SetServoFB() {
  servo(1, BeginF);
  servo(2, BeginB);
}

void WF() {
  servo(1, waitF);
}

void WB() {
  servo(2, waitB);
}

void DF() {
  servo(1, DropF);
  delay(120);  //ปล่อยออกไม่ทันเพิ่ม delay
  servo(1, BeginF);
}

void DB() {
  servo(2, DropB);
  delay(100);  //ปล่อยออกไม่ทันเพิ่ม delay
  servo(2, BeginB);
}