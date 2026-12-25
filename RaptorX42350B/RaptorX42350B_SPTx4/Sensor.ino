// analog() Analog() CaribrateSensor() ReadValueSensorEEPROM() อยู่ในไลบรารี RaptorX42350B แล้ว
// analog() = ค่าดิบ 0-4095 (ของเดิม 0-1023)   Analog() = 0 (ขาว) ถึง 1000 (ดำ) เหมือนเดิม

// อัลตราโซนิก: Trig เสียบช่อง A10  Echo เสียบช่อง A11
Ultrasonic ultrasonic(GPIO_A10, GPIO_A11);
int Ultra() {
  int Dis = ultrasonic.read();
  if (Dis == 0) Dis = 30;
  if (Dis > 30) Dis = 30;
  return Dis;
}
