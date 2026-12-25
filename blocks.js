/* บล็อกภาษาไทยสำหรับ RAPTOR X4 + ตัวแปลงบล็อกเป็นโค้ด C (Arduino) */
'use strict';
(function () {
  const B = window.Blockly;
  const C = { start: '#c88a1e', motor: '#d9603b', sensor: '#2f9e8f', line: '#3c8f4a', servo: '#7b5cc4', gyro: '#3b77c7', sound: '#c0508a', mission: '#a5682a', show: '#5b6b7d', rx4: '#c23b2e', rx4set: '#8e2a52', cfg: '#6d4c41' };
  const CH = (a, b, pre = '') => Array.from({ length: b - a + 1 }, (_, i) => [pre + (a + i), String(a + i)]);
  const SENS = Array.from({ length: 8 }, (_, i) => ['A' + i, String(i)]);
  // ช่อง A8–A11 มีเฉพาะ RAPTOR 2350B (คำสั่งเดินตามเส้นใช้ A0–A7 เท่านั้น)
  const SENS_ALL = SENS.slice();
  const setPlugs = (n) => { SENS_ALL.length = 8; for (let i = 8; i < n; i++) SENS_ALL.push(['A' + i, String(i)]); };
  const num = (name, check = 'Number') => ({ type: 'input_value', name, check });
  // บล็อกตั้งค่า: แต่ละแถว = ข้อความ + [ชื่อค่าในโค้ด C, ค่าตั้งต้น] ...  ค่าเหล่านี้ใส่ลงไฟล์หลักตอนสร้างโค้ด
  const CFG = {};
  function cfgBlock(type, title, rows) {
    const args = [], msg = ['⚙ ' + title + ' %1']; args.push({ type: 'input_end_row' });
    CFG[type] = [];
    rows.forEach((row) => {
      const parts = [];
      row.forEach((x) => {
        if (typeof x === 'string') parts.push(x.replace(/%/g, '%%'));
        else { args.push({ type: 'field_number', name: x[0], value: x[1] }); parts.push('%' + args.length); CFG[type].push(x); }
      });
      args.push({ type: 'input_end_row' }); parts.push('%' + args.length);
      msg.push(parts.join(' '));
    });
    return { type, message0: msg.join(' '), args0: args, colour: C.cfg, tooltip: 'วางไว้ในพื้นที่ได้เลย ไม่ต้องต่อกับบล็อกอื่น — ค่าจะใส่ลงโค้ดส่วนปรับจูน' };
  }
  const box = (pre, vals) => vals.flatMap((v, i) => [(i ? '' : '') , [pre + (i + 1), v]]).filter((x) => x !== '');

  const DEFS = [
    // ---------- เริ่มต้น
    { type: 'rx_setup', message0: 'เมื่อเริ่มทำงาน %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: C.start, tooltip: 'ทำครั้งเดียวตอนเปิดบอร์ด (setup)', style: undefined },
    { type: 'rx_loop', message0: 'ทำซ้ำตลอดไป %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: C.start, tooltip: 'ทำซ้ำไม่รู้จบ (loop)' },
    { type: 'rx_wait_ok', message0: 'รอกดปุ่ม OK', previousStatement: null, nextStatement: null, colour: C.start, tooltip: 'หยุดรอจนกดและปล่อยปุ่ม OK' },
    { type: 'rx_wait_btn', message0: 'รอกดปุ่ม %1', args0: [{ type: 'field_dropdown', name: 'B', options: [['OK', 'OK'], ['A', 'A'], ['B', 'B']] }], previousStatement: null, nextStatement: null, colour: C.start },
    { type: 'rx_delay', message0: 'รอ %1 มิลลิวินาที', args0: [num('MS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.start, tooltip: '1000 มิลลิวินาที = 1 วินาที' },
    { type: 'rx_millis', message0: 'เวลาตั้งแต่เปิดเครื่อง (ms)', output: 'Number', colour: C.start },
    // ---------- มอเตอร์ / ขับหุ่น
    { type: 'rx_drive', message0: '%1 ความเร็ว %2', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['เดินหน้า', 'fd'], ['ถอยหลัง', 'bk'], ['หมุนซ้าย', 'sl'], ['หมุนขวา', 'sr'], ['เลี้ยวซ้าย', 'tl'], ['เลี้ยวขวา', 'tr']] }, num('SPD')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.motor, tooltip: 'ความเร็ว 0–100' },
    { type: 'rx_drive_time', message0: '%1 ความเร็ว %2 นาน %3 วินาที แล้วหยุด', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['เดินหน้า', 'fd'], ['ถอยหลัง', 'bk'], ['หมุนซ้าย', 'sl'], ['หมุนขวา', 'sr'], ['เลี้ยวซ้าย', 'tl'], ['เลี้ยวขวา', 'tr']] }, num('SPD'), num('SEC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.motor },
    { type: 'rx_fd2', message0: 'ล้อซ้าย %1 ล้อขวา %2', args0: [num('L'), num('R')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.motor, tooltip: 'ความเร็ว −100…100 ค่าลบ = ถอยหลัง' },
    { type: 'rx_motor', message0: 'มอเตอร์ %1 กำลัง %2', args0: [{ type: 'field_dropdown', name: 'CH', options: CH(1, 4, 'M') }, num('POW')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.motor, tooltip: 'กำลัง −100…100 (0 = เบรก)' },
    { type: 'rx_stop', message0: 'หยุดมอเตอร์ทั้งหมด', previousStatement: null, nextStatement: null, colour: C.motor },
    { type: 'rx_encoder', message0: 'เอนโค้ดเดอร์ %1', args0: [{ type: 'field_dropdown', name: 'CH', options: CH(1, 4, 'E') }], output: 'Number', colour: C.motor },
    { type: 'rx_encoder_reset', message0: 'ล้างค่าเอนโค้ดเดอร์ทั้งหมด', previousStatement: null, nextStatement: null, colour: C.motor },
    // ---------- เซนเซอร์
    { type: 'rx_analog', message0: 'ค่าเซนเซอร์ %1', args0: [{ type: 'field_dropdown', name: 'CH', options: SENS_ALL }], output: 'Number', colour: C.sensor, tooltip: '0–4095' },
    { type: 'rx_digital', message0: 'เซนเซอร์ %1 แบบดิจิทัล', args0: [{ type: 'field_dropdown', name: 'CH', options: SENS_ALL }], output: 'Number', colour: C.sensor, tooltip: '0 หรือ 1' },
    { type: 'rx_button', message0: 'ปุ่ม %1 ถูกกด', args0: [{ type: 'field_dropdown', name: 'B', options: [['OK', 'OK'], ['A', 'A'], ['B', 'B']] }], output: 'Boolean', colour: C.sensor },
    { type: 'rx_knob', message0: 'ค่าปุ่มหมุน', output: 'Number', colour: C.sensor, tooltip: '0–4095' },
    { type: 'rx_battery', message0: 'แรงดันแบต (โวลต์)', output: 'Number', colour: C.sensor },
    // ---------- ตามเส้น
    { type: 'rx_line_cal', message0: 'คาลิเบรตเซนเซอร์เส้น %1 วินาที', args0: [num('SEC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.line, tooltip: 'เลื่อนหุ่นผ่านเส้นและพื้นระหว่างนี้' },
    { type: 'rx_line_black', message0: 'เส้น %1', args0: [{ type: 'field_dropdown', name: 'C', options: [['ดำ บนพื้นขาว', 'true'], ['ขาว บนพื้นดำ', 'false']] }], previousStatement: null, nextStatement: null, colour: C.line },
    { type: 'rx_line_pos', message0: 'ตำแหน่งเส้น', output: 'Number', colour: C.line, tooltip: '−3500…+3500 (0 = กลาง)' },
    { type: 'rx_line_read', message0: 'ค่าเส้นช่อง %1', args0: [{ type: 'field_dropdown', name: 'CH', options: SENS }], output: 'Number', colour: C.line, tooltip: '0 (พื้น) … 1000 (เส้น)' },
    { type: 'rx_line_detected', message0: 'เจอเส้น', output: 'Boolean', colour: C.line },
    { type: 'rx_line_follow', message0: 'เดินตามเส้น ความเร็ว %1 ความไว %2', args0: [num('SPD'), num('KP')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.line, tooltip: 'ใช้ในลูป: ความไวมาก = เลี้ยวแรง (ลอง 1–3)' },
    // ---------- เซอร์โว
    { type: 'rx_servo', message0: 'เซอร์โว %1 มุม %2 องศา', args0: [{ type: 'field_dropdown', name: 'CH', options: CH(0, 6, 'S') }, num('DEG')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.servo },
    { type: 'rx_servo_off', message0: 'ปล่อยเซอร์โว %1', args0: [{ type: 'field_dropdown', name: 'CH', options: CH(0, 6, 'S') }], previousStatement: null, nextStatement: null, colour: C.servo },
    // ---------- ไจโร
    { type: 'rx_gyro_reset', message0: 'ตั้งมุมไจโรเป็น 0', previousStatement: null, nextStatement: null, colour: C.gyro },
    { type: 'rx_gyro_yaw', message0: 'มุมหัน (องศา)', output: 'Number', colour: C.gyro, tooltip: '−180…180' },
    { type: 'rx_gyro_turn', message0: 'หมุนตามไจโร %1 องศา ความเร็ว %2', args0: [num('DEG'), num('SPD')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.gyro, tooltip: '+ = ซ้าย, − = ขวา' },
    { type: 'rx_gyro_straight', message0: 'เดินตรงตามไจโร ความเร็ว %1 นาน %2 มิลลิวินาที', args0: [num('SPD'), num('MS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.gyro },
    // ---------- เสียง / ไฟ
    { type: 'rx_beep', message0: 'บี๊บ', previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'rx_sound', message0: 'เสียงความถี่ %1 Hz นาน %2 ms', args0: [num('F'), num('MS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'rx_led', message0: 'ไฟ LED %1', args0: [{ type: 'field_dropdown', name: 'ON', options: [['เปิด', 'true'], ['ปิด', 'false']] }], previousStatement: null, nextStatement: null, colour: C.sound },
    // ---------- ภารกิจ (RaptorX4_Mission.h)
    { type: 'rx_m_ffe', message0: '%1 ตรงตามไจโร ความเร็ว %2 ระยะ %3', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FFe'], ['ถอยหลัง', 'BBe']] }, num('SPD'), num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.mission, tooltip: 'ระยะเป็นค่าเอนโค้ดเดอร์' },
    { type: 'rx_m_ff', message0: '%1 จนเจอเส้น ความเร็ว %2 แล้วต่ออีก %3', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FF'], ['ถอยหลัง', 'BB']] }, num('SPD'), num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.mission },
    { type: 'rx_m_turn', message0: '%1', args0: [{ type: 'field_dropdown', name: 'T', options: [['หมุนซ้าย 90°', 'SpinL'], ['หมุนขวา 90°', 'SpinR'], ['เลี้ยวซ้าย 90°', 'TurnL'], ['เลี้ยวขวา 90°', 'TurnR'], ['ถอยเลี้ยวซ้าย 90°', 'TurnBL'], ['ถอยเลี้ยวขวา 90°', 'TurnBR']] }], previousStatement: null, nextStatement: null, colour: C.mission },
    { type: 'rx_m_stop', message0: 'หยุดนิ่ง %1 มิลลิวินาที', args0: [num('MS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.mission, tooltip: 'หยุดโดยรักษามุมหัน' },
    { type: 'rx_m_reset', message0: 'เริ่มนับมุมใหม่ (ResetAngle)', previousStatement: null, nextStatement: null, colour: C.mission },
    // ---------- แสดงผล
    { type: 'rx_print', message0: 'พิมพ์ %1', args0: [{ type: 'input_value', name: 'V' }], previousStatement: null, nextStatement: null, colour: C.show, tooltip: 'ส่งข้อความไป Serial Monitor' },
    { type: 'rx_dash', message0: 'ส่งค่าแดชบอร์ด ชื่อ %1 ค่า %2', args0: [{ type: 'field_input', name: 'K', text: 'ค่า1' }, { type: 'input_value', name: 'V' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.show, tooltip: 'ดูค่าสดได้ที่แท็บ ค่าสด' },
    // ---------- RAPTOR X4 (ชุดคำสั่งภารกิจ SPTx4 จาก xExample) ใช้กับบล็อก "ภารกิจ RAPTOR X4"
    { type: 'rx4_run', message0: 'ภารกิจ RAPTOR X4 กดปุ่ม OK แล้วเริ่ม %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: C.rx4, tooltip: 'เปิดเครื่องแล้วรอกด OK (จอแสดงค่าเซนเซอร์) กดแล้วทำคำสั่งข้างในตามลำดับ (เหมือน RUN() ในโค้ด C)' },
    { type: 'rx4_setdef', message0: 'ชุดคำสั่ง SET %1 ชื่อ %2 %3 %4', args0: [{ type: 'field_number', name: 'N', value: 1, min: 1, max: 999, precision: 1 }, { type: 'field_input', name: 'NOTE', text: '' }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: C.rx4set, tooltip: 'รวมคำสั่งเป็นชุด (เหมือน void SET1() ในไฟล์ xRUN) ลากมาเพิ่มได้กี่ชุดก็ได้ เลขจะต่อให้อัตโนมัติ (แก้เลขเองได้) ชื่อใส่หรือไม่ใส่ก็ได้ แล้วใช้บล็อก "ทำชุดคำสั่ง SET" เรียกใช้' },
    { type: 'rx4_st', message0: 'หยุดรอกดปุ่ม OK (จอแสดงค่าเซนเซอร์)', previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'ST(); หยุดล็อกล้อ กด OK แล้วทำต่อ' },
    { type: 'rx4_ff', message0: '%1 จนเจอเส้น ความเร็ว %2 ระยะ %3', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FF'], ['ถอยหลัง', 'BB']] }, num('SPD'), num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'FF / BB: วิ่งครบระยะ encoder แล้ววิ่งช้า ๆ จนเซนเซอร์เจอเส้นดำ แล้ววิ่งกลับตามค่าในบล็อกตั้งค่า (ความเร็ว 0–1000)' },
    { type: 'rx4_ff_full', message0: '%1 จนเจอเส้น ความเร็ว %2 ระยะ %3 แล้ววิ่งกลับ %4 ความเร็วกลับ %5', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FF'], ['ถอยหลัง', 'BB']] }, num('SPD'), num('ENC'), num('RET'), num('RSPD')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'กำหนดระยะและความเร็วที่วิ่งกลับหลังเจอเส้นเอง' },
    { type: 'rx4_ffe', message0: '%1 ตามระยะ ความเร็ว %2 ระยะ %3', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FFe'], ['ถอยหลัง', 'BBe']] }, num('SPD'), num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'FFe / BBe: วิ่งตรงตามไจโรครบระยะ encoder แล้วหยุด (เร่ง/ชะลอให้เอง)' },
    { type: 'rx4_ffe1', message0: '%1 ตามระยะ %2 (ความเร็วต่อเนื่อง)', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FFe'], ['ถอยหลัง', 'BBe']] }, num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'FFe(ระยะ) ความเร็วตั้งไว้ในโปรแกรม เหมาะใช้ต่อกับการเลี้ยว' },
    { type: 'rx4_ffd', message0: '%1 จนเจอเส้น ระยะ %2 เลยเส้นอีก %3 %4', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FFd'], ['ถอยหลัง', 'BBd']] }, num('ENC'), num('PLUS'), { type: 'field_dropdown', name: 'DROP', options: [['ไม่ปล่อยลูกบาศก์', '0'], ['แล้วปล่อยลูกบาศก์', '1']] }], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'FFd / BBd: วิ่งหาเส้น เตรียมปล่อยลูกบาศก์ระหว่างทาง เลือกปล่อยเมื่อถึงเส้นได้' },
    { type: 'rx4_box_spin', message0: '%1 %2 ช่อง แล้ว %3 ปรับระยะ %4', args0: [{ type: 'field_dropdown', name: 'M', options: [['เดินหน้า', 'FSpin'], ['ถอยหลัง', 'BSpin'], ['เดินหน้าหาเส้น', 'FFSpin'], ['ถอยหลังหาเส้น', 'BBSpin']] }, { type: 'field_dropdown', name: 'N', options: CH(1, 5) }, { type: 'field_dropdown', name: 'A', options: [['หมุนซ้าย', 'l'], ['หมุนขวา', 'r'], ['หยุด', 's']] }, num('PLUS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'นับช่องด้วยระยะในบล็อก "ตั้งค่าระยะนับช่อง" แล้วหมุนตัว 90° (ปรับระยะ + / − เพิ่มได้)' },
    { type: 'rx4_box_turn', message0: '%1 %2 ช่อง แล้ว %3 ปรับระยะ %4', args0: [{ type: 'field_dropdown', name: 'M', options: [['เดินหน้า', 'FTurn'], ['ถอยหลัง', 'BTurn']] }, { type: 'field_dropdown', name: 'N', options: CH(1, 5) }, { type: 'field_dropdown', name: 'A', options: [['เลี้ยวซ้าย', 'l'], ['เลี้ยวขวา', 'r'], ['เลี้ยวซ้าย 45°', 'L'], ['เลี้ยวขวา 45°', 'R'], ['หยุด', 's']] }, num('PLUS')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'FTurn / BTurn: นับช่องแล้วเลี้ยวโค้ง' },
    { type: 'rx4_spin', message0: '%1 90° %2', args0: [{ type: 'field_dropdown', name: 'T', options: [['หมุนซ้าย', 'SpinL'], ['หมุนขวา', 'SpinR']] }, { type: 'field_dropdown', name: 'S', options: [['ความเร็วปกติ', ''], ['ความเร็วต่ำ (ที่แคบ)', '1']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'หมุนอยู่กับที่ 90° แล้วเข้ามุมด้วยไจโร' },
    { type: 'rx4_turn', message0: '%1', args0: [{ type: 'field_dropdown', name: 'T', options: [['เลี้ยวซ้าย 90°', 'TurnL'], ['เลี้ยวขวา 90°', 'TurnR'], ['ถอยหลังเลี้ยวซ้าย 90°', 'TurnBL'], ['ถอยหลังเลี้ยวขวา 90°', 'TurnBR']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'เลี้ยวโค้งเข้ามุม (ระยะเลี้ยวตั้งในบล็อกตั้งค่าการหมุน)' },
    { type: 'rx4_turn45', message0: '%1 มุม %2 องศา', args0: [{ type: 'field_dropdown', name: 'T', options: [['เลี้ยวซ้าย', 'TurnL45'], ['เลี้ยวขวา', 'TurnR45'], ['ถอยหลังเลี้ยวซ้าย', 'TurnBL45'], ['ถอยหลังเลี้ยวขวา', 'TurnBR45']] }, num('DEG')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'เลี้ยวโค้งตามมุมที่กำหนด (ปกติ 45)' },
    { type: 'rx4_tk', message0: 'ข้ามตะเกียบ %1 ความเร็ว %2 ระยะ %3', args0: [{ type: 'field_dropdown', name: 'D', options: [['เดินหน้า', 'FTK'], ['ถอยหลัง', 'BTK']] }, num('SPD'), num('ENC')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'ใช้ไจโรจับการสั่นให้ข้ามพ้นตะเกียบ แนะนำวิ่งช้า ๆ' },
    { type: 'rx4_slope', message0: '%1', args0: [{ type: 'field_dropdown', name: 'T', options: [['เดินหน้าขึ้นสะพาน', 'UpSlope'], ['เดินหน้าลงสะพาน', 'DownSlope'], ['ถอยหลังขึ้นสะพาน', 'BUpSlope'], ['ถอยหลังลงสะพาน', 'BDownSlope']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'ถ้าใช้ไม่ได้ ใช้ "เดินหน้าตามระยะ" แทน' },
    { type: 'rx4_set', message0: '%1 พร้อมตั้งมุมใหม่', args0: [{ type: 'field_dropdown', name: 'T', options: [['เดินหน้า', 'SetF'], ['ถอยหลัง', 'SetB']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'SetF / SetB: ชนขอบให้ตรงแล้วรีเซ็ตมุม' },
    { type: 'rx4_cal', message0: 'ชดเชยมุม %1 องศา', args0: [num('DEG')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'Cal: + = หุ่นเอียงไปทางซ้าย, − = เอียงไปทางขวา (สะสมจนกว่าจะล้าง)' },
    { type: 'rx4_cal_reset', message0: 'ล้างค่าชดเชยมุม', previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'CalReset();' },
    { type: 'rx4_reset_angle', message0: 'ตั้งมุมตอนนี้เป็น 180° (หุ่นต้องหยุดนิ่ง)', previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'ResetAngle_Z(); ใช้เมื่อจำเป็นเท่านั้น' },
    { type: 'rx4_cube', message0: 'ลูกบาศก์: %1', args0: [{ type: 'field_dropdown', name: 'T', options: [['เตรียมปล่อย ด้านหน้า', 'WF'], ['เตรียมปล่อย ด้านหลัง', 'WB'], ['ปล่อย ด้านหน้า', 'DF'], ['ปล่อย ด้านหลัง', 'DB']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'มุมเซอร์โวตั้งในบล็อก "ตั้งค่าเซอร์โวลูกบาศก์" (S1 = หน้า, S2 = หลัง)' },
    { type: 'rx4_motor4', message0: 'มอเตอร์ M1 %1 M2 %2 M3 %3 M4 %4', args0: [num('M1'), num('M2'), num('M3'), num('M4')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: '−1000…1000 (M1 ซ้ายหน้า M2 ขวาหน้า M3 ซ้ายหลัง M4 ขวาหลัง)' },
    { type: 'rx4_mt', message0: 'มอเตอร์ ซ้าย %1 ขวา %2', args0: [num('L'), num('R')], inputsInline: true, previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: '−1000…1000 สั่งคู่ซ้าย (M1 M3) และคู่ขวา (M2 M4)' },
    { type: 'rx4_stop', message0: '%1', args0: [{ type: 'field_dropdown', name: 'T', options: [['หยุดมอเตอร์ (ปล่อยล้อ)', 'MotorStop()'], ['เบรกล็อกล้อ', 'MotorShot(255)']] }], previousStatement: null, nextStatement: null, colour: C.rx4 },
    { type: 'rx4_reset_pid', message0: '%1', args0: [{ type: 'field_dropdown', name: 'T', options: [['เริ่มความเร็วใหม่ (ResetSpeed)', 'ResetSpeed'], ['ล้างค่า PID (ResetPID)', 'ResetPID']] }], previousStatement: null, nextStatement: null, colour: C.rx4, tooltip: 'ใช้หลังสั่งมอเตอร์เองหรือเปลี่ยนมุมเอง' },
    { type: 'rx4_analog', message0: 'ค่าเซนเซอร์ %1 (0–1000)', args0: [{ type: 'field_dropdown', name: 'CH', options: [['A0 หน้าซ้าย', '0'], ['A1 หน้ากลาง', '1'], ['A2 หน้าขวา', '2'], ['A3 หลังขวา', '3'], ['A4 หลังกลาง', '4'], ['A5 หลังซ้าย', '5']] }], output: 'Number', colour: C.rx4, tooltip: 'Analog(ช่อง) ค่าหลังคาลิเบรต 0 = ขาว 1000 = ดำ' },
    // ตั้งค่า (วางแยกไว้ในพื้นที่ ไม่ต้องต่อกับบล็อกอื่น)
    cfgBlock('rx4_cfg_main', 'ตั้งค่าหุ่น: เซนเซอร์ / ความเร็ว', [
      ['เจอเส้นดำเมื่อค่าเซนเซอร์เกิน', ['valueSen', 550]], ['ความเร็วต่ำสุด', ['lowspeed', 350]],
      ['เดินหน้าเจอเส้นแล้ววิ่งกลับ ความเร็ว', ['FF_SpeedReturn', 120], 'ระยะ', ['FF_ReturnValue', 450]],
      ['ถอยหลังเจอเส้นแล้ววิ่งกลับ ความเร็ว', ['BB_SpeedReturn', 120], 'ระยะ', ['BB_ReturnValue', 450]],
    ]),
    cfgBlock('rx4_cfg_turn', 'ตั้งค่าการหมุน / เลี้ยว', [
      ['หมุนซ้าย ความเร็ว', ['Speed_SpinL', 600], 'ระยะ', ['ValueEncoder_SpinL', 650]],
      ['หมุนขวา ความเร็ว', ['Speed_SpinR', 600], 'ระยะ', ['ValueEncoder_SpinR', 650]],
      ['หมุนซ้ายแบบช้า ความเร็ว', ['LowSpeed_SpinL', 350], 'ระยะ', ['ValueEncoder_LowSpinL', 800]],
      ['หมุนขวาแบบช้า ความเร็ว', ['LowSpeed_SpinR', 350], 'ระยะ', ['ValueEncoder_LowSpinR', 800]],
      ['ชดเชยมุมต่อการหมุน ซ้าย', ['CalSpinL', 0], 'ขวา', ['CalSpinR', 0]],
      ['ระยะเลี้ยว ซ้าย', ['ValueEncoder_TurnL', 1000], 'ขวา', ['ValueEncoder_TurnR', 1100]],
      ['ระยะถอยหลังเลี้ยว ซ้าย', ['ValueEncoder_TurnBL', 1200], 'ขวา', ['ValueEncoder_TurnBR', 1200]],
    ]),
    cfgBlock('rx4_cfg_box', 'ตั้งค่าระยะนับช่อง (ช่อง 1 – 5)', [
      ['เดินหน้าแล้วหมุน', ...box('FspinBox', [1800, 4000, 7000, 8800, 11100])],
      ['ถอยหลังแล้วหมุน', ...box('BspinBox', [2000, 4100, 6300, 8500, 11000])],
      ['เดินหน้าหาเส้นแล้วหมุน', ...box('FFspinBox', [1200, 3000, 6000, 7000, 9000])],
      ['ถอยหลังหาเส้นแล้วหมุน', ...box('BBspinBox', [1500, 3500, 5500, 7000, 9000])],
      ['เดินหน้าแล้วเลี้ยว', ...box('FTurnBox', [800, 3000, 5000, 7300, 0])],
      ['ถอยหลังแล้วเลี้ยว', ...box('BTurnBox', [600, 2700, 5000, 7300, 0])],
    ]),
    cfgBlock('rx4_cfg_servo', 'ตั้งค่าเซอร์โวลูกบาศก์', [
      ['ด้านหน้า (S1) มุมเริ่ม', ['BeginF', 110], 'เตรียมปล่อย', ['waitF', 110], 'ปล่อย', ['DropF', 33]],
      ['ด้านหลัง (S2) มุมเริ่ม', ['BeginB', 165], 'เตรียมปล่อย', ['waitB', 165], 'ปล่อย', ['DropB', 74]],
    ]),
  ];
  DEFS.forEach((d) => { delete d.style; });
  B.common.defineBlocksWithJsonArray(DEFS);
  // hats: only one each
  // ---- ชุดคำสั่ง SET: นักเรียนเพิ่มเองได้ไม่จำกัด
  const setDefs = (ws) => (ws ? ws.getAllBlocks(false).filter((x) => x.type === 'rx4_setdef' && !x.isInsertionMarker()) : []);
  const setLabel = (d) => { const note = String(d.getFieldValue('NOTE') || '').trim(); return 'SET ' + d.getFieldValue('N') + (note ? ' ' + note : ''); };
  {
    const init = B.Blocks.rx4_setdef.init;
    B.Blocks.rx4_setdef.init = function () {
      init.call(this);
      // ลากชุดใหม่มาวาง: ถ้าเลขซ้ำกับชุดที่มีอยู่ ให้ใช้เลขถัดไปที่ว่าง
      this.setOnChange(function (ev) {
        if (this.isInFlyout || this.numbered_ || !this.workspace || this.workspace.isDragging && this.workspace.isDragging()) return;
        if (ev && ev.type === B.Events.BLOCK_CREATE && ev.blockId !== this.id) return;
        this.numbered_ = true;
        const used = new Set(setDefs(this.workspace).filter((x) => x !== this).map((x) => +x.getFieldValue('N')));
        let n = +this.getFieldValue('N');
        if (used.has(n)) { n = 1; while (used.has(n)) n++; this.setFieldValue(n, 'N'); }
      });
    };
  }
  B.Blocks.rx4_setcall = {
    init() {
      const blk = this;
      this.appendDummyInput().appendField('ทำชุดคำสั่ง').appendField(new B.FieldDropdown(function () {
        const ws = blk.workspace && (blk.isInFlyout ? blk.workspace.targetWorkspace : blk.workspace);
        const opts = setDefs(ws).sort((a, c) => a.getFieldValue('N') - c.getFieldValue('N')).map((d) => [setLabel(d), String(d.getFieldValue('N'))]);
        const cur = this.getValue && this.getValue();
        if (cur && !opts.some((o) => o[1] === cur)) opts.push(['SET ' + cur, cur]);
        return opts.length ? opts : [['SET 1', '1']];
      }), 'N');
      this.setPreviousStatement(true); this.setNextStatement(true);
      this.setColour(C.rx4set);
      this.setTooltip('ทำคำสั่งทั้งหมดในบล็อก "ชุดคำสั่ง SET" ที่เลือก (รายการมาจากชุดที่สร้างไว้)');
    },
  };
  // ---- บล็อก "โค้ด C": เก็บคำสั่งที่แปลงเป็นบล็อกไม่ได้ (แก้ข้อความได้ทีละบรรทัด)
  const codeBlock = (top) => ({
    init() {
      if (top) { this.setColour('#3d4652'); this.setTooltip('โค้ด C ระดับไฟล์ (ตัวแปร/ฟังก์ชัน) ที่แปลงเป็นบล็อกไม่ได้ — ใส่ลงโค้ดตามนี้ทุกตัวอักษร'); }
      else { this.setPreviousStatement(true); this.setNextStatement(true); this.setColour('#4a5563'); this.setTooltip('คำสั่งโค้ด C ที่แปลงเป็นบล็อกไม่ได้ — ใส่ลงโค้ดตามนี้ทุกตัวอักษร'); }
      this.rows_(['']);
    },
    rows_(lines) {
      while (this.inputList.length) this.removeInput(this.inputList[0].name);
      lines.forEach((l, i) => this.appendDummyInput('L' + i).appendField(i ? '' : (top ? 'โค้ด C (ไฟล์)' : 'โค้ด C')).appendField(new B.FieldTextInput(l), 'T' + i));
    },
    lines_() { return this.inputList.map((inp, i) => this.getFieldValue('T' + i)).filter((x) => x != null); },
    saveExtraState() { return { lines: this.lines_() }; },
    loadExtraState(s) { this.rows_(s && s.lines && s.lines.length ? s.lines : ['']); },
  });
  B.Blocks.rx_code = codeBlock(false);
  B.Blocks.rx_cglobal = codeBlock(true);
  ['rx_setup', 'rx_loop', 'rx4_run', 'rx4_setdef'].forEach((t) => {
    const b = B.Blocks[t]; const init = b.init;
    b.init = function () { init.call(this); this.hat = 'cap'; };
  });

  // ================================================================= generator
  const G = new B.CodeGenerator('Arduino');
  const O = { ATOMIC: 0, CALL: 2, UNARY: 3, MUL: 5, ADD: 6, REL: 8, EQ: 9, AND: 13, OR: 14, COND: 15, ASSIGN: 16, NONE: 99 };
  G.ORDER = O;
  G.addReservedWords('setup,loop,int,long,float,double,char,bool,void,if,else,for,while,do,return,break,continue,switch,case,default,true,false,const,static,unsigned,signed,class,struct,new,delete,this,auto,register,volatile,goto,sizeof,typedef,union,enum,extern,inline,namespace,using,template,typename,operator,public,private,protected,virtual,friend,HIGH,LOW,INPUT,OUTPUT,Serial,delay,millis,motor,servo,analog,digital,encoder,fd,bk,sl,sr,tl,tr,ao,beep,sound,led,knob,battery,A0,A1,A2,A3,A4,A5,A6,A7,min,max,abs,map,constrain,random');
  G.INDENT = '  ';
  G.init = function (ws) {
    B.CodeGenerator.prototype.init.call(this, ws);
    if (!this.nameDB_) {
      this.nameDB_ = new B.Names(this.RESERVED_WORDS_);
      // keep Thai names readable: GCC accepts UTF-8 identifiers
      this.nameDB_.safeName = (n) => {
        n = String(n || '').trim().replace(/[^\p{L}\p{M}\p{N}_]+/gu, '_');
        if (!n) return 'ไม่มีชื่อ';
        return /^[\p{N}\p{M}]/u.test(n) ? 'ค่า_' + n : n;
      };
    } else this.nameDB_.reset();
    this.nameDB_.setVariableMap(ws.getVariableMap());
    this.nameDB_.populateVariables(ws);
    this.nameDB_.populateProcedures(ws);
    this.uses = new Set();
    this.funcs = [];
    this.setCalls = new Set();
    this.rawTop = [];
  };
  G.scrub_ = function (block, code, thisOnly) {
    const next = block.nextConnection && block.nextConnection.targetBlock();
    return code + (thisOnly ? '' : this.blockToCode(next));
  };
  G.scrubNakedValue = (line) => line + ';\n';
  G.quote_ = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
  const v = (b, n, o = O.NONE, d = '0') => G.valueToCode(b, n, o) || d;
  const st = (b, n) => G.statementToCode(b, n);
  const F = G.forBlock;
  const secMs = (x) => (/^-?[\d.]+$/.test(x) ? String(Math.round(parseFloat(x) * 1000)) : `(${x}) * 1000`);
  const varName = (b, f = 'VAR') => G.nameDB_.getName(b.getFieldValue(f), B.Names.NameType.VARIABLE);

  F.rx_setup = () => null; F.rx_loop = () => null;
  F.rx_wait_ok = () => 'waitSW_OK();\n';
  F.rx_wait_btn = (b) => `waitSW_${b.getFieldValue('B')}();\n`;
  F.rx_delay = (b) => `delay(${v(b, 'MS')});\n`;
  F.rx_millis = () => ['millis()', O.CALL];
  F.rx_drive = (b) => `${b.getFieldValue('DIR')}(${v(b, 'SPD')});\n`;
  F.rx_drive_time = (b) => `${b.getFieldValue('DIR')}(${v(b, 'SPD')});\ndelay(${secMs(v(b, 'SEC', O.MUL))});\nao();\n`;
  F.rx_fd2 = (b) => `fd2(${v(b, 'L')}, ${v(b, 'R')});\n`;
  F.rx_motor = (b) => `motor(${b.getFieldValue('CH')}, ${v(b, 'POW')});\n`;
  F.rx_stop = () => 'ao();\n';
  F.rx_encoder = (b) => [`encoder(${b.getFieldValue('CH')})`, O.CALL];
  F.rx_encoder_reset = () => 'encoderReset(0);\n';
  F.rx_analog = (b) => [`analog(${b.getFieldValue('CH')})`, O.CALL];
  F.rx_digital = (b) => [`digital(${b.getFieldValue('CH')})`, O.CALL];
  F.rx_button = (b) => [`SW_${b.getFieldValue('B')}() == 1`, O.EQ];
  F.rx_knob = () => ['knob()', O.CALL];
  F.rx_battery = () => ['battery()', O.CALL];
  F.rx_line_cal = (b) => `lineCalibrate(${secMs(v(b, 'SEC', O.MUL))});\n`;
  F.rx_line_black = (b) => `lineSetBlack(${b.getFieldValue('C')});\n`;
  F.rx_line_pos = () => ['linePosition()', O.CALL];
  F.rx_line_read = (b) => [`lineRead(${b.getFieldValue('CH')})`, O.CALL];
  F.rx_line_detected = () => ['lineDetected()', O.CALL];
  F.rx_line_follow = (b) => { G.uses.add('follow'); return `lineFollow(${v(b, 'SPD')}, ${v(b, 'KP')});\n`; };
  F.rx_servo = (b) => `servo(${b.getFieldValue('CH')}, ${v(b, 'DEG')});\n`;
  F.rx_servo_off = (b) => `servoOff(${b.getFieldValue('CH')});\n`;
  F.rx_gyro_reset = () => { G.uses.add('gyro'); return 'gyroReset();\n'; };
  F.rx_gyro_yaw = () => { G.uses.add('gyro'); return ['gyroYaw()', O.CALL]; };
  F.rx_gyro_turn = (b) => { G.uses.add('gyro'); return `gyroTurn(${v(b, 'DEG')}, ${v(b, 'SPD', O.NONE, '40')});\n`; };
  F.rx_gyro_straight = (b) => { G.uses.add('gyro'); return `gyroStraight(${v(b, 'SPD')}, ${v(b, 'MS')});\n`; };
  F.rx_beep = () => 'beep();\n';
  F.rx_sound = (b) => `sound(${v(b, 'F')}, ${v(b, 'MS')});\n`;
  F.rx_led = (b) => `led(${b.getFieldValue('ON')});\n`;
  F.rx_m_ffe = (b) => { G.uses.add('mission'); return `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')});\n`; };
  F.rx_m_ff = (b) => { G.uses.add('mission'); return `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')});\n`; };
  F.rx_m_turn = (b) => { G.uses.add('mission'); return `${b.getFieldValue('T')}();\n`; };
  F.rx_m_stop = (b) => { G.uses.add('mission'); return `Stop(${v(b, 'MS')});\n`; };
  F.rx_m_reset = () => { G.uses.add('mission'); return 'CalReset();\nResetAngle_Z();\n'; };
  // ---- RAPTOR X4 (SPTx4)
  const R4 = (fn) => (b) => { G.uses.add('spt'); return fn(b); };
  F.rx4_run = () => null; F.rx4_setdef = () => null; F.rx_cglobal = () => null;
  F.rx_code = (b) => b.lines_().join('\n') + '\n';
  F.rx4_setcall = R4((b) => { const n = String(Math.max(1, Math.round(+b.getFieldValue('N') || 1))); G.setCalls.add(n); return `SET${n}();\n`; });
  ['rx4_cfg_main', 'rx4_cfg_turn', 'rx4_cfg_box', 'rx4_cfg_servo'].forEach((t) => { F[t] = () => null; });
  F.rx4_st = R4(() => 'ST();\n');
  F.rx4_ff = R4((b) => `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')});\n`);
  F.rx4_ff_full = R4((b) => `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')}, ${v(b, 'RET')}, ${v(b, 'RSPD')});\n`);
  F.rx4_ffe = R4((b) => `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')});\n`);
  F.rx4_ffe1 = R4((b) => `${b.getFieldValue('D')}(${v(b, 'ENC')});\n`);
  F.rx4_ffd = R4((b) => `${b.getFieldValue('D')}(${v(b, 'ENC')}, ${v(b, 'PLUS')}${b.getFieldValue('DROP') === '1' ? ', 1' : ''});\n`);
  const boxCall = (b) => { const p = v(b, 'PLUS'); return `${b.getFieldValue('M')}(${b.getFieldValue('N')}, '${b.getFieldValue('A')}'${p === '0' ? '' : ', ' + p});\n`; };
  F.rx4_box_spin = R4(boxCall); F.rx4_box_turn = R4(boxCall);
  F.rx4_spin = R4((b) => `${b.getFieldValue('T')}(${b.getFieldValue('S')});\n`);
  F.rx4_turn = R4((b) => `${b.getFieldValue('T')}();\n`);
  F.rx4_turn45 = R4((b) => `${b.getFieldValue('T')}(${v(b, 'DEG', O.NONE, '45')});\n`);
  F.rx4_tk = R4((b) => `${b.getFieldValue('D')}(${v(b, 'SPD')}, ${v(b, 'ENC')});\n`);
  F.rx4_slope = R4((b) => `${b.getFieldValue('T')}();\n`);
  F.rx4_set = R4((b) => `${b.getFieldValue('T')}();\n`);
  F.rx4_cal = R4((b) => `Cal(${v(b, 'DEG')});\n`);
  F.rx4_cal_reset = R4(() => 'CalReset();\n');
  F.rx4_reset_angle = R4(() => 'ResetAngle_Z();\n');
  F.rx4_cube = R4((b) => `${b.getFieldValue('T')}();\n`);
  // Motor() สั่งทันที (motor()/MT() ของชุดคำสั่งจำกัดความถี่ อาจข้ามคำสั่งที่ตามด้วย delay)
  F.rx4_motor4 = R4((b) => `Motor(${v(b, 'M1')}, ${v(b, 'M2')}, ${v(b, 'M3')}, ${v(b, 'M4')});\n`);
  F.rx4_mt = R4((b) => { const l = v(b, 'L', O.NONE), r = v(b, 'R', O.NONE); return `Motor(${l}, ${r}, ${l}, ${r});\n`; });
  F.rx4_stop = R4((b) => `${b.getFieldValue('T')};\n`);
  F.rx4_reset_pid = R4((b) => `${b.getFieldValue('T')}();\n`);
  F.rx4_analog = (b) => { G.uses.add('spt'); return [`Analog(${b.getFieldValue('CH')})`, O.CALL]; };
  F.rx_print = (b) => { G.uses.add('serial'); return `Serial.println(${v(b, 'V', O.NONE, '""')});\n`; };
  F.rx_dash = (b) => {
    G.uses.add('serial');
    const k = String(b.getFieldValue('K') || 'v').replace(/[=\n"\\]/g, '_');
    return `Serial.print("@${k}="); Serial.println(${v(b, 'V')});\n`;
  };

  // ---- standard blocks
  F.controls_if = (b) => {
    let n = 0, code = '';
    do {
      code += (n ? ' else ' : '') + `if (${v(b, 'IF' + n, O.NONE, 'false')}) {\n${st(b, 'DO' + n)}}`;
      n++;
    } while (b.getInput('IF' + n));
    if (b.getInput('ELSE')) code += ` else {\n${st(b, 'ELSE')}}`;
    return code + '\n';
  };
  F.controls_ifelse = F.controls_if;
  F.controls_repeat_ext = (b) => {
    const i = G.nameDB_.getDistinctName('i', B.Names.NameType.VARIABLE);
    return `for (int ${i} = 0; ${i} < ${v(b, 'TIMES', O.REL)}; ${i}++) {\n${st(b, 'DO')}}\n`;
  };
  F.controls_repeat = (b) => {
    const i = G.nameDB_.getDistinctName('i', B.Names.NameType.VARIABLE);
    return `for (int ${i} = 0; ${i} < ${b.getFieldValue('TIMES')}; ${i}++) {\n${st(b, 'DO')}}\n`;
  };
  F.controls_whileUntil = (b) => {
    let c = v(b, 'BOOL', b.getFieldValue('MODE') === 'UNTIL' ? O.UNARY : O.NONE, 'false');
    if (b.getFieldValue('MODE') === 'UNTIL') c = '!' + (/^\(.*\)$/.test(c) || /^[\w.]+(\(\))?$/u.test(c) ? c : `(${c})`);
    return `while (${c}) {\n${st(b, 'DO')}  delay(1);\n}\n`;
  };
  F.controls_for = (b) => {
    const x = varName(b);
    const by = v(b, 'BY', O.ASSIGN, '1');
    return `for (${x} = ${v(b, 'FROM', O.ASSIGN)}; ${by.startsWith('-') ? `${x} >= ` : `${x} <= `}${v(b, 'TO', O.REL)}; ${x} += ${by}) {\n${st(b, 'DO')}}\n`;
  };
  F.controls_flow_statements = (b) => (b.getFieldValue('FLOW') === 'BREAK' ? 'break;\n' : 'continue;\n');
  F.logic_compare = (b) => {
    const op = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[b.getFieldValue('OP')];
    const o = op === '==' || op === '!=' ? O.EQ : O.REL;
    return [`${v(b, 'A', o)} ${op} ${v(b, 'B', o)}`, o];
  };
  F.logic_operation = (b) => {
    const and = b.getFieldValue('OP') === 'AND'; const o = and ? O.AND : O.OR;
    return [`${v(b, 'A', o, and ? 'true' : 'false')} ${and ? '&&' : '||'} ${v(b, 'B', o, and ? 'true' : 'false')}`, o];
  };
  F.logic_negate = (b) => [`!${v(b, 'BOOL', O.UNARY, 'true')}`, O.UNARY];
  F.logic_boolean = (b) => [b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false', O.ATOMIC];
  F.logic_ternary = (b) => [`${v(b, 'IF', O.COND, 'false')} ? ${v(b, 'THEN', O.COND)} : ${v(b, 'ELSE', O.COND)}`, O.COND];
  F.math_number = (b) => { const n = Number(b.getFieldValue('NUM')); return [String(n), n < 0 ? O.UNARY : O.ATOMIC]; };
  F.math_arithmetic = (b) => {
    const op = b.getFieldValue('OP');
    if (op === 'POWER') return [`pow(${v(b, 'A')}, ${v(b, 'B')})`, O.CALL];
    const [s, o] = { ADD: ['+', O.ADD], MINUS: ['-', O.ADD], MULTIPLY: ['*', O.MUL], DIVIDE: ['/', O.MUL] }[op];
    return [`${v(b, 'A', o)} ${s} ${v(b, 'B', o + 0.5)}`, o];
  };
  F.math_single = (b) => {
    const op = b.getFieldValue('OP'); const x = v(b, 'NUM', O.NONE);
    const m = { ROOT: `sqrt(${x})`, ABS: `fabs(${x})`, NEG: `-(${x})`, LN: `log(${x})`, LOG10: `log10(${x})`, EXP: `exp(${x})`, POW10: `pow(10, ${x})` }[op];
    return [m || x, O.CALL];
  };
  F.math_modulo = (b) => [`(long)(${v(b, 'DIVIDEND')}) % (long)(${v(b, 'DIVISOR', O.NONE, '1')})`, O.MUL];
  F.math_random_int = (b) => [`random(${v(b, 'FROM')}, (${v(b, 'TO')}) + 1)`, O.CALL];
  F.math_constrain = (b) => [`constrain(${v(b, 'VALUE')}, ${v(b, 'LOW')}, ${v(b, 'HIGH')})`, O.CALL];
  F.math_round = (b) => [`${{ ROUND: 'round', ROUNDUP: 'ceil', ROUNDDOWN: 'floor' }[b.getFieldValue('OP')]}(${v(b, 'NUM')})`, O.CALL];
  F.math_change = (b) => `${varName(b)} += ${v(b, 'DELTA', O.ASSIGN)};\n`;
  F.text = (b) => [G.quote_(b.getFieldValue('TEXT')), O.ATOMIC];
  F.variables_get = (b) => [varName(b), O.ATOMIC];
  F.variables_set = (b) => `${varName(b)} = ${v(b, 'VALUE', O.ASSIGN)};\n`;
  const procName = (b) => G.nameDB_.getName(b.getFieldValue('NAME'), B.Names.NameType.PROCEDURE);
  const procDef = (b, ret) => {
    const args = b.getVars().map((a) => 'float ' + G.nameDB_.getName(a, B.Names.NameType.VARIABLE));
    let body = st(b, 'STACK');
    const r = ret ? v(b, 'RETURN', O.NONE) : '';
    if (ret) body += `  return ${r || '0'};\n`;
    G.funcs.push({ sig: `${ret ? 'float' : 'void'} ${procName(b)}(${args.join(', ')})`, body });
    return null;
  };
  F.procedures_defnoreturn = (b) => procDef(b, false);
  F.procedures_defreturn = (b) => procDef(b, true);
  const procArgs = (b) => b.getVars().map((_, i) => v(b, 'ARG' + i)).join(', ');
  F.procedures_callnoreturn = (b) => `${procName(b)}(${procArgs(b)});\n`;
  F.procedures_callreturn = (b) => [`${procName(b)}(${procArgs(b)})`, O.CALL];
  F.procedures_ifreturn = (b) => `if (${v(b, 'CONDITION', O.NONE, 'false')}) {\n  return${b.hasReturnValue_ ? ' ' + v(b, 'VALUE') : ''};\n}\n`;

  // ================================================================= whole program
  const isFn = (t) => /^[^;{=]*\([^;{]*\)\s*(const\s*)?\{/.test(t.replace(/^(\s*\/\/[^\n]*\n)+/, '').trim());
  function generate(ws) {
    G.init(ws);
    const tops = ws.getTopBlocks(true);
    let setup = '', loop = '', run = '', hasRun = false;
    const sets = {};
    const cfgVals = {};
    for (const t of tops) {
      if (t.isEnabled && !t.isEnabled()) continue;
      if (CFG[t.type]) { if (!cfgVals[t.type]) cfgVals[t.type] = t; continue; }
      if (t.type === 'rx4_run') { hasRun = true; run += G.statementToCode(t, 'DO'); }
      else if (t.type === 'rx4_setdef') { G.uses.add('spt'); const n = String(Math.max(1, Math.round(+t.getFieldValue('N') || 1))); if (!(n in sets)) { const note = String(t.getFieldValue('NOTE') || '').replace(/[\r\n]+/g, ' ').trim(); sets[n] = (note ? `  // ${note}\n` : '') + G.statementToCode(t, 'DO'); } }
      else if (t.type === 'rx_cglobal') G.rawTop.push(t.lines_().join('\n'));
      else if (t.type === 'rx_setup') setup += G.statementToCode(t, 'DO');
      else if (t.type === 'rx_loop') loop += G.statementToCode(t, 'DO');
      else if (t.type.startsWith('procedures_def')) G.blockToCode(t);
    }
    const vars = ws.getAllVariables().map((x) => G.nameDB_.getName(x.getId(), B.Names.NameType.VARIABLE));
    const spt = hasRun || G.uses.has('spt') || Object.keys(cfgVals).length > 0;
    generate.usesSPT = spt;
    if (spt) return genSPT(setup, loop, run, vars, cfgVals, sets);
    const mission = G.uses.has('mission');
    const gyro = G.uses.has('gyro');
    let out = '// สร้างจากบล็อกโดย Alternative IDE — แก้ที่บล็อก ไม่ต้องแก้โค้ดนี้\n';
    out += mission ? '#include <RaptorX4_Mission.h>\n' : '#include <RaptorX4.h>\n';
    if (gyro && !mission) out += '#include <RaptorX4_Gyro.h>\n';
    out += '\n';
    if (mission) out += '// ท่าเซอร์โวที่คำสั่งภารกิจเรียกใช้ (ปลั๊ก S1 = หน้า, S2 = หลัง)\nvoid WF() { servo(1, 110); }\nvoid WB() { servo(2, 165); }\nvoid DF() { servo(1, 33); delay(120); servo(1, 110); }\nvoid DB() { servo(2, 74); delay(100); servo(2, 165); }\n\n';
    if (vars.length) out += vars.map((n) => `float ${n} = 0;`).join('\n') + '\n\n';
    for (const t of G.rawTop) if (!isFn(t)) out += `${t}\n`;
    if (G.uses.has('follow')) out += 'void lineFollow(int spd, float kp) {\n  float turn = linePosition() / 100.0 * kp;\n  fd2(spd + turn, spd - turn);\n}\n\n';
    for (const f of G.funcs) out += `${f.sig};\n`;
    if (G.funcs.length) out += '\n';
    out += 'void setup() {\n';
    out += '  Serial.begin(115200);\n';
    out += mission ? '  BeginEASY32();\n' : '  raptorBegin();\n';
    if (gyro && !mission) out += '  gyroBegin();\n';
    out += setup + '}\n\nvoid loop() {\n' + loop + '}\n';
    for (const f of G.funcs) out += `\n${f.sig} {\n${f.body}}\n`;
    for (const t of G.rawTop) if (isFn(t)) out += `\n${t}\n`;
    return out;
  }

  // โปรแกรมที่ใช้หมวด RAPTOR X4: ไฟล์หลักจากแม่แบบตัวอย่าง 11 + แท็บชุดคำสั่ง (renderer/spt.js)
  function genSPT(setup, loop, run, vars, cfgVals, sets) {
    const T = window.RX4SPT;
    if (!T) return '// ไม่พบชุดคำสั่ง RAPTOR X4 (spt.js)\n';
    let cfg = '//------------------------------ ค่าปรับจูน (แก้ที่บล็อก "ตั้งค่า") ------------------------------//\n';
    for (const [type, items] of Object.entries(CFG)) {
      const blk = cfgVals[type];
      for (const [name, def] of items) {
        let val = blk ? Number(blk.getFieldValue(name)) : def;
        if (!Number.isFinite(val)) val = def;
        if (/^(valueSen|lowspeed)$|Box\d$|^(Begin|wait|Drop)[FB]$/.test(name)) cfg += `#define ${name} ${Math.round(val)}\n`;
        else if (/^CalSpin/.test(name)) cfg += `float ${name} = ${val.toFixed(2)};\n`;
        else cfg += `int ${name} = ${Math.round(val)};\n`;
      }
    }
    cfg += '//----------------------------------------------------------------------------------------------//\n\n';
    let globals = '';
    if (vars.length) globals += '\n' + vars.map((n) => `float ${n} = 0;`).join('\n') + '\n';
    if (G.uses.has('follow')) globals += '\nvoid lineFollow(int spd, float kp) {\n  float turn = linePosition() / 100.0 * kp;\n  fd2(spd + turn, spd - turn);\n}\n';
    for (const t of G.rawTop) if (!isFn(t)) globals += `${t}\n`;
    for (const f of G.funcs) globals += `${f.sig};\n`;
    if (globals) globals += '\n';
    let funcs = '';
    // ชุดคำสั่ง SET: ที่ถูกเรียกแต่ยังไม่มีบล็อก ให้เป็นชุดว่าง (คอมไพล์ผ่าน)
    for (const n of G.setCalls) if (!(n in sets)) sets[n] = '';
    // ชุดคำสั่ง SET อยู่ในแท็บ xRUN.ino เหมือนตัวอย่าง 11
    let xrun = '// แท็บนี้สร้างจากบล็อก "ชุดคำสั่ง SET" — แก้ที่บล็อก (หรือใช้ แก้ไข → วางเส้นทางสนาม)\n// เรียกใช้จากบล็อก "ทำชุดคำสั่ง SET" ในภารกิจ (ฟังก์ชัน RUN ในไฟล์หลัก)\n';
    for (const n of Object.keys(sets).sort((a, c) => a - c)) xrun += `\nvoid SET${n}() {\n${sets[n] || `  // ยังไม่มีคำสั่ง: ลากบล็อกใส่ "ชุดคำสั่ง SET ${n}"\n`}}\n`;
    xrun += '\nvoid END() {\n}\n';
    generate.extraFiles = { 'xRUN.ino': xrun };
    for (const f of G.funcs) funcs += `\n${f.sig} {\n${f.body}}\n`;
    for (const t of G.rawTop) if (isFn(t)) funcs += `\n${t}\n`;
    return T.main.replace('/*@GLOBALS@*/', globals).replace('/*@CFG@*/', cfg).replace('/*@SETUP@*/', setup)
      .replace('/*@RUN@*/', run).replace('/*@LOOP@*/', loop).replace('/*@FUNCS@*/', funcs);
  }

  // ================================================================= toolbox
  const sh = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
  const blk = (type, inputs, fields) => ({ kind: 'block', type, ...(inputs ? { inputs } : {}), ...(fields ? { fields } : {}) });
  const TOOLBOX = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: 'เริ่มต้น', colour: C.start, contents: [blk('rx_setup'), blk('rx_loop'), blk('rx_wait_ok'), blk('rx_wait_btn'), blk('rx_delay', { MS: sh(1000) }), blk('rx_millis')] },
      { kind: 'category', name: 'เคลื่อนที่', colour: C.motor, contents: [blk('rx_drive', { SPD: sh(50) }), blk('rx_drive_time', { SPD: sh(50), SEC: sh(1) }), blk('rx_fd2', { L: sh(50), R: sh(50) }), blk('rx_stop'), blk('rx_motor', { POW: sh(50) }), blk('rx_encoder'), blk('rx_encoder_reset')] },
      { kind: 'category', name: 'เซนเซอร์', colour: C.sensor, contents: [blk('rx_analog'), blk('rx_digital'), blk('rx_button'), blk('rx_knob'), blk('rx_battery')] },
      { kind: 'category', name: 'ตามเส้น', colour: C.line, contents: [blk('rx_line_cal', { SEC: sh(3) }), blk('rx_line_black'), blk('rx_line_follow', { SPD: sh(40), KP: sh(1) }), blk('rx_line_pos'), blk('rx_line_read'), blk('rx_line_detected')] },
      { kind: 'category', name: 'เซอร์โว', colour: C.servo, contents: [blk('rx_servo', { DEG: sh(90) }), blk('rx_servo_off')] },
      { kind: 'category', name: 'ไจโร', colour: C.gyro, contents: [blk('rx_gyro_reset'), blk('rx_gyro_yaw'), blk('rx_gyro_turn', { DEG: sh(90), SPD: sh(40) }), blk('rx_gyro_straight', { SPD: sh(50), MS: sh(1000) })] },
      { kind: 'category', name: 'ภารกิจ', colour: C.mission, contents: [blk('rx_m_reset'), blk('rx_m_ffe', { SPD: sh(60), ENC: sh(500) }), blk('rx_m_ff', { SPD: sh(60), ENC: sh(100) }), blk('rx_m_turn'), blk('rx_m_stop', { MS: sh(200) })] },
      { kind: 'category', name: 'RAPTOR X4', colour: C.rx4, contents: [
        { kind: 'label', text: 'เริ่มภารกิจ' }, blk('rx4_run'), blk('rx4_st'),
        { kind: 'label', text: 'ชุดคำสั่ง SET: ลากมาเพิ่มได้หลายชุด เลขต่อให้เอง' }, blk('rx4_setdef'), blk('rx4_setcall'),
        { kind: 'label', text: 'วิ่งหาเส้น / ตามระยะ' }, blk('rx4_ff', { SPD: sh(600), ENC: sh(500) }), blk('rx4_ff_full', { SPD: sh(600), ENC: sh(500), RET: sh(450), RSPD: sh(120) }), blk('rx4_ffe', { SPD: sh(500), ENC: sh(2000) }), blk('rx4_ffe1', { ENC: sh(1000) }), blk('rx4_ffd', { ENC: sh(2000), PLUS: sh(0) }),
        { kind: 'label', text: 'นับช่อง' }, blk('rx4_box_spin', { PLUS: sh(0) }), blk('rx4_box_turn', { PLUS: sh(0) }),
        { kind: 'label', text: 'หมุน / เลี้ยว' }, blk('rx4_spin'), blk('rx4_turn'), blk('rx4_turn45', { DEG: sh(45) }),
        { kind: 'label', text: 'ลูกบาศก์' }, blk('rx4_cube'),
        { kind: 'label', text: 'ตะเกียบ / สะพาน / มุม' }, blk('rx4_tk', { SPD: sh(200), ENC: sh(4000) }), blk('rx4_slope'), blk('rx4_set'), blk('rx4_cal', { DEG: sh(1.5) }), blk('rx4_cal_reset'), blk('rx4_reset_angle'),
        { kind: 'label', text: 'มอเตอร์ (−1000 … 1000)' }, blk('rx4_mt', { L: sh(150), R: sh(150) }), blk('rx4_motor4', { M1: sh(500), M2: sh(500), M3: sh(500), M4: sh(500) }), blk('rx4_stop'), blk('rx4_reset_pid'),
        { kind: 'label', text: 'เซนเซอร์' }, blk('rx4_analog'),
        { kind: 'label', text: 'ตั้งค่า (วางแยกไว้ ไม่ต้องต่อ)' }, blk('rx4_cfg_main'), blk('rx4_cfg_turn'), blk('rx4_cfg_box'), blk('rx4_cfg_servo'),
      ] },
      { kind: 'category', name: 'เสียง/ไฟ', colour: C.sound, contents: [blk('rx_beep'), blk('rx_sound', { F: sh(1000), MS: sh(200) }), blk('rx_led')] },
      { kind: 'category', name: 'แสดงผล', colour: C.show, contents: [blk('rx_print', { V: { shadow: { type: 'text', fields: { TEXT: 'สวัสดี' } } } }), blk('rx_dash', { V: { block: { type: 'rx_analog' } } })] },
      { kind: 'sep' },
      { kind: 'category', name: 'เงื่อนไข', colour: '#5b80a5', contents: [blk('controls_if'), { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }, blk('logic_compare', { B: sh(500) }), blk('logic_operation'), blk('logic_negate'), blk('logic_boolean')] },
      { kind: 'category', name: 'วนซ้ำ', colour: '#5ba55b', contents: [blk('controls_repeat_ext', { TIMES: sh(4) }), blk('controls_whileUntil'), blk('controls_for', { FROM: sh(1), TO: sh(10), BY: sh(1) }), blk('controls_flow_statements')] },
      { kind: 'category', name: 'คณิต', colour: '#5b67a5', contents: [blk('math_number'), blk('math_arithmetic', { A: sh(1), B: sh(1) }), blk('math_single', { NUM: sh(9) }), blk('math_modulo', { DIVIDEND: sh(10), DIVISOR: sh(3) }), blk('math_round', { NUM: sh(3.5) }), blk('math_constrain', { VALUE: sh(50), LOW: sh(0), HIGH: sh(100) }), blk('math_random_int', { FROM: sh(1), TO: sh(100) }), blk('text')] },
      { kind: 'category', name: 'ตัวแปร', colour: '#a55b80', custom: 'VARIABLE' },
      { kind: 'category', name: 'ฟังก์ชัน', colour: '#995ba5', custom: 'PROCEDURE' },
    ],
  };

  const START = { blocks: { languageVersion: 0, blocks: [
    { type: 'rx_setup', x: 40, y: 40, inputs: { DO: { block: { type: 'rx_beep', next: { block: { type: 'rx_wait_ok' } } } } } },
    { type: 'rx_loop', x: 40, y: 200 },
  ] } };

  const THEME = B.Theme.defineTheme('altdark', {
    base: B.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#14161a', toolboxBackgroundColour: '#1b1e23', toolboxForegroundColour: '#e6e8eb',
      flyoutBackgroundColour: '#22262d', flyoutForegroundColour: '#ccd', flyoutOpacity: 1, scrollbarColour: '#3a404a',
      insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#F5A623', selectedGlowColour: '#F5A623',
    },
    fontStyle: { family: "'IBM Plex Sans Thai', sans-serif", weight: '500', size: 12 },
  });

  // ================================================================= โค้ด C → บล็อก (สลับจากโหมดโค้ด C กลับมาเป็นบล็อก)
  // คำสั่งที่ตรงกับบล็อกจะกลายเป็นบล็อกนั้น ส่วนที่แปลงไม่ได้เก็บไว้ในบล็อก "โค้ด C" ตามเดิมทุกตัวอักษร
  const NUMRE = '(-?(?:\\d+\\.?\\d*|\\.\\d+))';
  let MATCHERS = null;
  function buildMatchers() {
    const ws = new B.Workspace(); G.init(ws);
    const out = [];
    const types = [];
    (function walk(items) { for (const it of items) { if (it.contents) walk(it.contents); else if (it.kind === 'block' && !types.includes(it.type)) types.push(it.type); } })(TOOLBOX.contents);
    for (const type of types) {
      if (/^(rx_setup|rx_loop|rx4_run|rx4_setdef|rx4_setcall|rx_code|rx_cglobal)$/.test(type) || type.startsWith('procedures') || type.startsWith('controls_') || /^rx4_cfg/.test(type)) continue;
      let b; try { b = ws.newBlock(type); } catch (e) { continue; }
      if (!b.previousConnection) { b.dispose(); continue; }
      const nums = [], drops = []; let ok = true;
      for (const inp of b.inputList) {
        if (inp.connection && inp.type === B.inputs.inputTypes.VALUE) { const sh = ws.newBlock('math_number'); inp.connection.connect(sh.outputConnection); nums.push([inp.name, sh]); }
        else if (inp.connection) ok = false;
        for (const f of inp.fieldRow) if (f.name && f instanceof B.FieldDropdown) drops.push([f.name, f.getOptions(false).map((o) => o[1])]);
        else if (f.name && !(f instanceof B.FieldLabel)) ok = false;
      }
      if (!ok) { b.dispose(); continue; }
      let combos = [{}];
      for (const [name, vals] of drops) { const nx = []; for (const c of combos) for (const v2 of vals) nx.push({ ...c, [name]: v2 }); combos = nx; if (combos.length > 400) break; }
      for (const c of combos) {
        for (const [k, v2] of Object.entries(c)) b.setFieldValue(v2, k);
        nums.forEach(([, sh], i) => sh.setFieldValue(910001 + i * 7, 'NUM'));
        let code; try { G.init(ws); code = G.blockToCode(b, true); } catch (e) { continue; }
        if (typeof code !== 'string' || !code.trim() || code.trim().split('\n').length !== 1) continue;
        let re = code.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*').replace(/,\\s\*/g, '\\s*,\\s*').replace(/\\\(/g, '\\s*\\(');
        const order = [];
        nums.forEach(([name], i) => { const s = String(910001 + i * 7); const at = re.indexOf(s); if (at >= 0) { order.push([at, name]); } });
        order.sort((x, y) => x[0] - y[0]);
        nums.forEach(([, ], i) => { re = re.replace(String(910001 + i * 7), NUMRE); });
        // อาร์กิวเมนต์ตัวท้ายที่ไม่ใส่ = 0 (เช่น FTurn(1, 'r') กับ FTurn(1, 'r', 0))
        let alt = null;
        if (order.length) { const last = '\\s*,\\s*' + NUMRE; if (re.includes(last + '\\)')) alt = re.replace(last + '\\)', '\\)'); }
        out.push({ type, fields: c, inputs: order.map((o) => o[1]), re: new RegExp('^' + re + '$'), alt: alt && new RegExp('^' + alt + '$'), rx4: type.startsWith('rx4_') });
      }
      b.dispose();
    }
    ws.dispose();
    return out;
  }
  // แยกข้อความเป็นชิ้นระดับบนสุด: คำสั่งที่จบด้วย ; / บล็อก {...} (รวม else) / บรรทัด # / คอมเมนต์ที่อยู่เดี่ยว
  function splitTop(src) {
    const items = []; let i = 0, start = 0, depth = 0, paren = 0; const n = src.length;
    const push = (end) => { const t = src.slice(start, end).trim(); if (t) items.push(t); start = end; };
    const onlyCmt = (s) => !s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').trim();
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? n : e; if (depth === 0 && paren === 0 && onlyCmt(src.slice(start, i))) { i = end; push(end); continue; } i = end; continue; }
      if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const lone = depth === 0 && paren === 0 && onlyCmt(src.slice(start, i)); i = e < 0 ? n : e + 2; if (lone) push(i); continue; }
      if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c) { if (src[i] === '\\') i++; i++; } i++; continue; }
      if (c === '#' && depth === 0 && onlyCmt(src.slice(start, i))) { push(i); let e = i; do { e = src.indexOf('\n', e + 1); } while (e > 0 && src[e - 1] === '\\'); i = e < 0 ? n : e; push(i); continue; }
      if (c === '(') paren++; else if (c === ')') paren--;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0 && paren === 0) { i++; const rest = src.slice(i); const m = /^\s*(else\b|while\s*\(|;)/.exec(rest); if (m && m[1] !== ';') { i += m[0].length - (m[1].startsWith('while') ? m[1].length : 0); if (m[1].startsWith('while')) { const e = src.indexOf(';', i); i = e < 0 ? n : e + 1; push(i); } continue; } if (m) i += m[0].length; push(i); continue; } }
      else if (c === ';' && depth === 0 && paren === 0) { i++; push(i); continue; }
      i++;
    }
    push(n);
    return items;
  }
  const bodyOf = (fn) => { const a = fn.indexOf('{'), b = fn.lastIndexOf('}'); return a < 0 || b < a ? '' : fn.slice(a + 1, b); };
  const dedent = (s) => { const ls = s.replace(/\t/g, '  ').split('\n'); while (ls.length && !ls[0].trim()) ls.shift(); while (ls.length && !ls[ls.length - 1].trim()) ls.pop(); const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length)); return ls.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)); };
  const norm = (s) => s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([(),;{}=<>+\-*/])\s*/g, '$1').trim();
  const rawBlock = (text) => ({ type: 'rx_code', extraState: { lines: dedent(text) } });
  // คำสั่งในตัวฟังก์ชัน → รายการบล็อก
  function stmtsToBlocks(body, preferRx4) {
    if (!MATCHERS) MATCHERS = buildMatchers();
    const list = MATCHERS.slice().sort((a, b) => (b.rx4 === preferRx4) - (a.rx4 === preferRx4));
    const out = [];
    for (const st of splitTop(body)) {
      const one = st.replace(/\s+/g, ' ').trim();
      let m = /^SET(\d+)\s*\(\s*\)\s*;$/.exec(one);
      if (m) { out.push({ type: 'rx4_setcall', fields: { N: m[1] } }); continue; }
      let hit = null;
      if (!one.startsWith('//')) for (const mt of list) {
        let r = mt.re.exec(one), vals;
        if (r) vals = r.slice(1); else if (mt.alt && (r = mt.alt.exec(one))) vals = [...r.slice(1), '0'];
        if (!r) continue;
        const inputs = {}; mt.inputs.forEach((name, k) => { inputs[name] = { shadow: { type: 'math_number', fields: { NUM: Number(vals[k]) } } }; });
        hit = { type: mt.type, fields: { ...mt.fields }, ...(mt.inputs.length ? { inputs } : {}) }; break;
      }
      if (hit) { out.push(hit); continue; }
      const prev = out[out.length - 1];
      if (prev && prev.type === 'rx_code' && one.startsWith('//') && prev.extraState.lines.every((l) => l.trim().startsWith('//'))) prev.extraState.lines.push(...dedent(st));
      else out.push(rawBlock(st));
    }
    return out;
  }
  const chainOf = (arr) => arr.reduceRight((next, b) => (next ? { ...b, next: { block: next } } : b), null);
  const withDo = (blk, arr, name = 'DO') => (arr.length ? { ...blk, inputs: { ...(blk.inputs || {}), [name]: { block: chainOf(arr) } } } : blk);
  const CFGNAMES = new Map(); for (const [type, items] of Object.entries(CFG)) for (const [name] of items) CFGNAMES.set(name, type);
  // "#define X 5", "int A = 1, B = 2;" (ไม่สนคอมเมนต์ท้ายบรรทัด) → [[ชื่อ, ค่า]]
  function cfgPairs(line) {
    const s = line.replace(/\/\/.*$|\/\*.*?\*\//g, '').trim(); let m;
    if ((m = /^#define\s+(\w+)\s+(-?[\d.]+)$/.exec(s))) return [[m[1], Number(m[2])]];
    if ((m = /^(?:const\s+)?(?:int|float|long|double)\s+(.+);$/.exec(s))) { const out = []; for (const p of m[1].split(',')) { const q = /^\s*(\w+)\s*=\s*(-?[\d.]+)\s*$/.exec(p); if (!q) return []; out.push([q[1], Number(q[2])]); } return out; }
    return [];
  }
  const isCfgItem = (it) => { const ps = cfgPairs(it.replace(/^(\s*\/\/[^\n]*\n)+/, '').replace(/\n/g, ' ')); return ps.length > 0 && ps.every(([nm]) => CFGNAMES.has(nm)); };
  // files: [{name, text}] (ไฟล์แรก = ไฟล์หลัก)  คืน { json, notes:[ข้อความเตือน] }
  function fromC(files) {
    const T = window.RX4SPT, notes = [];
    const main = files[0].text.replace(/\r\n/g, '\n');
    const all = files.map((f) => f.text.replace(/\r\n/g, '\n'));
    const spt = !!T && (/\bvoid\s+RUN\s*\(/.test(all.join('\n')) || /RaptorX4_OPT\.h/.test(main));
    const top = [], globals = [], sets = [], cfgVals = {}, vars = [];
    let setup = [], loop = [], run = null;
    // ค่าปรับจูนจากทุกไฟล์
    for (const txt of all) for (const line of txt.split('\n')) for (const [name, val] of cfgPairs(line)) if (CFGNAMES.has(name) && Number.isFinite(val)) (cfgVals[CFGNAMES.get(name)] = cfgVals[CFGNAMES.get(name)] || {})[name] = val;
    const tmplItems = spt ? splitTop(T.main.replace(/\/\*@(GLOBALS|CFG|FUNCS)@\*\//g, '')) : [];
    const tmplSet = new Set(tmplItems.map(norm));
    const markRe = (marker) => { const it = tmplItems.find((x) => x.includes(`/*@${marker}@*/`)); if (!it) return null; const [a, b] = it.split(`/*@${marker}@*/`).map(norm); return [a, b]; };
    const grab = (item, marker) => { const p = markRe(marker); if (!p) return null; const n = norm(item); if (!n.startsWith(p[0]) || !n.endsWith(p[1])) return null; // ตำแหน่งจริงในข้อความเดิม
      const raw = item; const body = bodyOf(raw); const tb = bodyOf(tmplItems.find((x) => x.includes(`/*@${marker}@*/`))); const [ta, tz] = tb.split(`/*@${marker}@*/`);
      // หาเนื้อหาระหว่างส่วนหัว/ท้ายของแม่แบบ โดยเทียบทีละชิ้นคำสั่ง
      const bi = splitTop(body), ai = splitTop(ta).map(norm), zi = splitTop(tz).map(norm);
      let s = 0; while (s < ai.length && s < bi.length && norm(bi[s]) === ai[s]) s++;
      let e = bi.length; let z = zi.length; while (z > 0 && e > s && norm(bi[e - 1]) === zi[z - 1]) { e--; z--; }
      if (s !== ai.length || z !== 0) return null;
      return bi.slice(s, e).join('\n'); };
    const fileItems = files.map((f, k) => ({ name: f.name, items: splitTop(all[k]) }));
    for (const { name, items } of fileItems) {
      const isMain = name === files[0].name, isX = /^xrun\.ino$/i.test(name);
      if (!isMain && !isX) continue;
      for (const it of items) {
        const one = norm(it);
        if (!one) continue;
        if (/^\/\//.test(it) && !/\n/.test(it.trim()) && (/สร้างจากบล็อก|ชุดคำสั่ง RAPTOR X4|แท็บนี้สร้างจากบล็อก|เรียกใช้จากบล็อก|แก้ที่บล็อก/.test(it))) continue;
        let m;
        if ((m = /^void\s+SET(\d+)\s*\(\s*\)\s*\{/.exec(it.replace(/^(\s*\/\/[^\n]*\n)+/, '').trim()))) {
          let body = bodyOf(it), note = '';
          const lines = dedent(body); if (lines.length && /^\/\/\s*/.test(lines[0]) && !/^\/\/\s*ยังไม่มีคำสั่ง/.test(lines[0])) { note = lines[0].replace(/^\/\/\s*/, ''); lines.shift(); }
          body = lines.filter((l) => !/^\/\/\s*ยังไม่มีคำสั่ง/.test(l.trim())).join('\n');
          sets.push({ n: +m[1], note, blocks: stmtsToBlocks(body, true) }); continue;
        }
        if (/^void\s+END\s*\(\s*\)\s*\{\s*\}$/.test(one)) continue;
        if (/^void\s+SET\d+\s*\(\s*\)\s*;$/.test(one)) continue;
        if (isCfgItem(it)) continue;
        if (/^\/\*[\s\S]*\*\/$/.test(it.trim()) || it.trim().split('\n').every((l) => l.trim().startsWith('//'))) continue;
        if (spt && tmplSet.has(one)) continue;
        if (/^(?:\/\/[^\n]*\n\s*)*void\s+RUN\s*\(\s*\)\s*\{/.test(it)) { const g = spt ? grab(it, 'RUN') : null; run = stmtsToBlocks(g != null ? g : bodyOf(it), true); continue; }
        if (/^(?:\/\/[^\n]*\n\s*)*void\s+setup\s*\(\s*\)\s*\{/.test(it)) {
          let g = spt ? grab(it, 'SETUP') : null;
          if (g == null && spt) { notes.push('ฟังก์ชัน setup() ถูกแก้จากแม่แบบ: ใช้ของแม่แบบแทน'); continue; }
          if (g == null) g = splitTop(bodyOf(it)).filter((s) => !/^(Serial\.begin\(115200\)|raptorBegin\(\)|BeginEASY32\(\)|gyroBegin\(\))\s*;$/.test(norm(s))).join('\n');
          setup = stmtsToBlocks(g, spt); continue;
        }
        if (/^(?:\/\/[^\n]*\n\s*)*void\s+loop\s*\(\s*\)\s*\{/.test(it)) {
          let g = spt ? grab(it, 'LOOP') : bodyOf(it);
          if (g == null) { notes.push('ฟังก์ชัน loop() ถูกแก้จากแม่แบบ: ใช้ของแม่แบบแทน'); continue; }
          loop = stmtsToBlocks(g, spt); continue;
        }
        if (!spt && /^#include\s*<RaptorX4(_Mission|_Gyro)?\.h>$/.test(one)) continue;
        if (!spt && /^void (WF|WB|DF|DB)\(\)\{servo\(\d,\d+\);(delay\(\d+\);servo\(\d,\d+\);)?\}$/.test(one)) continue;
        if (/^void lineFollow\(int spd,float kp\)\{/.test(one)) continue;
        if ((m = /^float\s+([\p{L}\p{M}\p{N}_]+)\s*=\s*0\s*;$/u.exec(one)) && !CFGNAMES.has(m[1])) { vars.push(m[1]); continue; }
        if (/^(void|float|int)\s+\w+\s*\([^)]*\)\s*;$/.test(one)) continue;     // ต้นแบบฟังก์ชัน (Arduino สร้างให้เอง)
        globals.push(it);
      }
    }
    // แท็บย่อยที่ถูกแก้ (จะถูกแทนด้วยชุดคำสั่งมาตรฐานเมื่อใช้บล็อก)
    if (spt) for (const f of files.slice(1)) { if (/^xrun\.ino$/i.test(f.name) || !(f.name in T.files) || f.edited === false) continue; const strip = (s) => norm(s.replace(/^#define\s+\w*(Box\d|Begin[FB]|wait[FB]|Drop[FB])\b.*$/gm, '').replace(/\/\/[^\n]*/g, '')); if (strip(f.text) !== strip(T.files[f.name])) notes.push(`แท็บ ${f.name} ถูกแก้: โหมดบล็อกจะใช้ชุดคำสั่งมาตรฐานแทน (ส่วนที่แก้ไม่ถูกนำมา)`); }
    // วางบล็อก: คอลัมน์ซ้าย = ภารกิจ/setup/loop/SET  คอลัมน์ขวา = ตั้งค่า + โค้ด C อื่น ๆ
    let y = 40; const L = [], R = [];
    const ids = new Map(); vars.forEach((v2, k) => ids.set(v2, 'v' + k));
    if (run || spt) L.push(withDo({ type: 'rx4_run' }, run || []));
    if (setup.length || !spt) L.push(withDo({ type: 'rx_setup' }, setup));
    if (loop.length || !spt) L.push(withDo({ type: 'rx_loop' }, loop));
    sets.sort((a, b) => a.n - b.n).forEach((s) => L.push(withDo({ type: 'rx4_setdef', fields: { N: s.n, NOTE: s.note } }, s.blocks)));
    if (spt) for (const type of Object.keys(CFG)) { const f = cfgVals[type] || {}; R.push({ type, ...(Object.keys(f).length ? { fields: f } : {}) }); }
    globals.forEach((g) => R.push({ type: 'rx_cglobal', extraState: { lines: dedent(g) } }));
    // ลำดับ: SET ก่อน (ให้ดรอปดาวน์ "ทำชุดคำสั่ง" มีรายการ) แล้วค่อยตำแหน่งจัดหลังโหลด
    const blocks = [...L.filter((b) => b.type === 'rx4_setdef'), ...L.filter((b) => b.type !== 'rx4_setdef'), ...R].map((b, k) => ({ ...b, x: R.includes(b) ? 700 : 40, y: y + k * 10 }));
    const json = { blocks: { languageVersion: 0, blocks } };
    if (vars.length) json.variables = vars.map((v2) => ({ name: v2, id: ids.get(v2) }));
    const cnt = (arr) => arr.reduce((s, b) => { let c = 0; for (let x = b.inputs && b.inputs.DO && b.inputs.DO.block; x; x = x.next && x.next.block) c += x.type === 'rx_code' ? 0 : 1; return s + c; }, 0);
    let raw = 0; (function walk(b) { if (!b) return; if (b.type === 'rx_code' && !b.extraState.lines.every((l) => l.trim().startsWith('//'))) raw++; if (b.inputs) for (const i of Object.values(b.inputs)) walk(i.block); if (b.next) walk(b.next.block); })({ inputs: Object.fromEntries(blocks.map((b, k) => [k, { block: b }])) });
    return { json, notes, raw, globals: globals.length, spt, sets: sets.length, total: cnt(L) };
  }
  // จัดตำแหน่งบล็อกบนสุดหลังโหลด (สูงจริงตามเนื้อหา)
  function layoutTops(ws) {
    let yl = 40, yr = 40;
    const tops = ws.getTopBlocks(false);
    const left = tops.filter((b) => !/^rx4_cfg|^rx_cglobal$/.test(b.type)), right = tops.filter((b) => /^rx4_cfg|^rx_cglobal$/.test(b.type));
    const rank = (b) => ({ rx4_run: 0, rx_setup: 1, rx_loop: 2, rx4_setdef: 3 }[b.type] ?? 4);
    left.sort((a, b) => rank(a) - rank(b) || (a.getFieldValue && b.getFieldValue && a.type === 'rx4_setdef' && b.type === 'rx4_setdef' ? a.getFieldValue('N') - b.getFieldValue('N') : 0));
    const lw = Math.max(380, ...left.map((b) => b.getHeightWidth().width));
    for (const b of left) { b.moveTo(new B.utils.Coordinate(40, yl)); yl += b.getHeightWidth().height + 40; }
    for (const b of right) { b.moveTo(new B.utils.Coordinate(40 + lw + 80, yr)); yr += b.getHeightWidth().height + 40; }
  }

  window.RX4Blocks = { generate, TOOLBOX, START, THEME, fromC, layoutTops, setPlugs };
})();

// ---- ตัวอย่างโปรแกรมบล็อก
(function () {
  const n = (x) => ({ shadow: { type: 'math_number', fields: { NUM: x } } });
  const chain = (arr) => arr.reduceRight((next, b) => (next ? { ...b, next: { block: next } } : b), null);
  const prog = (setup, loop) => ({ blocks: { languageVersion: 0, blocks: [
    { type: 'rx_setup', x: 40, y: 40, ...(setup.length ? { inputs: { DO: { block: chain(setup) } } } : {}) },
    { type: 'rx_loop', x: 660, y: 40, ...(loop.length ? { inputs: { DO: { block: chain(loop) } } } : {}) },
  ] } });
  window.RX4Blocks.EXAMPLES = [
    { name: 'blk_Square', title: 'เดินเป็นสี่เหลี่ยม', json: prog([
      { type: 'rx_wait_ok' },
      { type: 'controls_repeat_ext', inputs: { TIMES: n(4), DO: { block: chain([
        { type: 'rx_drive_time', fields: { DIR: 'fd' }, inputs: { SPD: n(50), SEC: n(1) } },
        { type: 'rx_drive_time', fields: { DIR: 'sr' }, inputs: { SPD: n(40), SEC: n(0.4) } },
      ]) } } },
      { type: 'rx_beep' },
    ], []) },
    { name: 'blk_LineFollow', title: 'เดินตามเส้น', json: prog([
      { type: 'rx_line_black', fields: { C: 'true' } },
      { type: 'rx_beep' },
      { type: 'rx_line_cal', inputs: { SEC: n(3) } },
      { type: 'rx_wait_ok' },
    ], [
      { type: 'rx_line_follow', inputs: { SPD: n(40), KP: n(1) } },
    ]) },
    { name: 'blk_Dashboard', title: 'ส่งค่าเซนเซอร์ไปแดชบอร์ด', json: prog([], [
      { type: 'rx_dash', fields: { K: 'A0' }, inputs: { V: { block: { type: 'rx_analog', fields: { CH: '0' } } } } },
      { type: 'rx_dash', fields: { K: 'A1' }, inputs: { V: { block: { type: 'rx_analog', fields: { CH: '1' } } } } },
      { type: 'rx_dash', fields: { K: 'BATT' }, inputs: { V: { block: { type: 'rx_battery' } } } },
      { type: 'controls_if', inputs: { IF0: { block: { type: 'rx_button', fields: { B: 'OK' } } }, DO0: { block: { type: 'rx_beep' } } } },
      { type: 'rx_delay', inputs: { MS: n(100) } },
    ]) },
    { name: 'blk_RaptorX4', title: 'ภารกิจ RAPTOR X4: SET 4 (ช่อง 3 ไปช่อง 1)', json: { blocks: { languageVersion: 0, blocks: [
      { type: 'rx4_setdef', x: 40, y: 200, fields: { N: 4, NOTE: 'ช่อง 3 ไปช่อง 1' }, inputs: { DO: { block: chain([
        ...[[1, 'r', -200], [1, 'l', 100], [1, 'l', 350], [2, 'l', -200], [1, 'r', 200], [1, 'l', 0]].map(([nb, a, p]) => ({ type: 'rx4_box_turn', fields: { M: 'FTurn', N: String(nb), A: a }, inputs: { PLUS: n(p) } })),
        { type: 'rx4_ffd', fields: { D: 'FFd', DROP: '0' }, inputs: { ENC: n(450), PLUS: n(0) } },
      ]) } } },
      { type: 'rx4_run', x: 40, y: 40, inputs: { DO: { block: chain([{ type: 'rx4_setcall', fields: { N: '4' } }, { type: 'rx4_st' }]) } } },
      { type: 'rx4_cfg_main', x: 700, y: 40 },
      { type: 'rx4_cfg_turn', x: 700, y: 300 },
      { type: 'rx4_cfg_box', x: 700, y: 720 },
      { type: 'rx4_cfg_servo', x: 700, y: 1100 },
    ] } } },
  ];
})();
