// ตัวจำลองหุ่น RAPTOR X4: ฟิสิกส์แบบล้อซ้าย-ขวา + คำสั่ง RaptorX4 / Gyro / Mission ในภาษา JS
// ใช้ได้ทั้งในหน้าต่างโปรแกรม (มี view.js วาดภาพ) และใน node สำหรับทดสอบ
(function (root) {
  const Fields = root.RX4Fields || (typeof require !== 'undefined' ? (require('./fields.js'), globalThis.RX4Fields) : null);
  const Tr = root.RX4Transpile || (typeof require !== 'undefined' ? require('./transpile.js') : null);

  // ---- ค่าของหุ่น (mm)
  const WHEEL_R = 21.5, TRACK = 122, VMAX = 650;          // ความเร็วสูงสุดที่ 100 % (mm/s)
  // จำนวนนับเอนโค้ดเดอร์ต่อล้อหมุน 1 รอบ (ค่าเริ่ม 1680 ตรงกับค่าระยะที่จูนไว้ในตัวอย่าง 11 บนสนาม 120 ซม.) ปรับได้ในหน้าจำลอง
  const CPR = 1680, CPMM = CPR / (2 * Math.PI * WHEEL_R);
  const TAU = 0.07;                                        // ค่าหน่วงของมอเตอร์ (s)
  const RAW_WHITE = 380, RAW_BLACK = 3550;
  // ตำแหน่งเซนเซอร์ (x ซ้าย+, z หน้า+)
  const BAR = Array.from({ length: 8 }, (_, k) => ({ x: (k - 3.5) * 8.5, z: 72 }));   // A0 = ขวาสุด
  // หุ่นภารกิจ (ต้นแบบ): เซนเซอร์หน้า 1 ตัว = A1, หลัง 1 ตัว = A4 (ช่องเดียวกับ senFC / senBC ของ Mission) ช่องอื่นไม่ได้ต่อ
  const SENS_FZ = 52;   // ใต้แผ่นฐาน มองลงพื้น
  const MISSION = [null, { x: 0, z: SENS_FZ }, null, null, { x: 0, z: -SENS_FZ }, null, null, null];
  const LAYOUT = { mission: MISSION, bar: BAR };
  const CUBES = 3, KICK_Z = 112;                         // ลูกบาศก์ในปล่องละ 3 ลูก, ตกห่างจากกลางหุ่น 112 mm
  const CUBE_COLORS = { front: [0xe53935, 0x1e88e5, 0x43a047], back: [0xfdd835, 0x8e24aa, 0xfb8c00] };   // ล่างสุดก่อน

  class Stop extends Error {}

  function createSim(opts = {}) {
    const S = {
      field: Fields.byId[opts.field || 'track'],
      t: 0,                                  // เวลาจำลอง (ms)
      x: 0, z: 0, th: 0, vl: 0, vr: 0,
      cmd: [0, 0, 0, 0], brake: [true, true, true, true],
      enc: [0, 0, 0, 0], encOff: [0, 0, 0, 0],
      servo: [null, null, null, null, null, null, null],
      led: false, btn: { A: 0, B: 0, OK: 0 },
      robot: opts.robot || 'mission', sensors: LAYOUT[opts.robot || 'mission'], raw: new Array(8).fill(RAW_WHITE),
      cubes: { front: CUBES, back: CUBES }, dropped: [], servoRest: [], kickT: { front: -1e9, back: -1e9 },
      yawZero: 0, trail: [], status: 'idle', waiting: null, error: null,
      speed: 1,
    };
    const listeners = { serial: [], beep: [], status: [] };
    // จำนวนนับเอนโค้ดเดอร์ต่อ 1 รอบล้อ ตั้งให้ตรงหุ่นจริงได้ (ค่าระยะในโค้ดจะได้ตรงสนาม)
    S.cpr = opts.cpr || CPR;
    const cpmm = () => S.cpr / (2 * Math.PI * WHEEL_R);
    const emit = (k, v) => listeners[k].forEach((f) => f(v));
    const skipped = new Set();
    let runId = 0, wall0 = 0, simAtWall0 = 0, paused = false;

    function reset() {
      const st = S.field.start;
      Object.assign(S, { t: 0, x: st.x, z: st.z, th: st.th, vl: 0, vr: 0, yawZero: st.th, led: false, error: null, waiting: null });
      S.cmd.fill(0); S.brake.fill(true); S.enc.fill(0); S.encOff.fill(0); S.servo.fill(null);
      S.trail = [[S.x, S.z]];
      S.cubes = { front: CUBES, back: CUBES }; S.dropped = []; S.servoRest = []; S.kickT = { front: -1e9, back: -1e9 };
      readSensors();
    }
    function setRobot(type) { if (!LAYOUT[type]) return; S.robot = type; S.sensors = LAYOUT[type]; readSensors(); emit('status', S); }
    // ยกหุ่นวางที่จุดเริ่ม โดยไม่หยุดโปรแกรม (ใช้ตอนโปรแกรมรอปุ่ม)
    function place() { const st = S.field.start; Object.assign(S, { x: st.x, z: st.z, th: st.th, vl: 0, vr: 0 }); S.trail = [[S.x, S.z]]; readSensors(); }
    // ย้ายหุ่นด้วยเมาส์; setStart จำตำแหน่งนี้เป็นจุดเริ่มของสนาม (ปุ่ม "วางหุ่นใหม่" จะกลับมาที่นี่)
    function moveTo(x, z, th) { Object.assign(S, { x, z, th, vl: 0, vr: 0 }); if (S.status !== 'running') S.yawZero = th; S.trail = [[x, z]]; readSensors(); }
    function setStart() { S.field.start = { x: S.x, z: S.z, th: S.th }; }
    function setField(id) { S.field = Fields.byId[id] || S.field; reset(); }

    // ---- ฟิสิกส์ (ก้าวละ 1 ms)
    function step(dt) {
      const side = (a, b) => {
        const ca = S.cmd[a], cb = S.cmd[b];
        const v = ca && cb ? (ca + cb) / 2 : ca || cb;
        return v / 100 * VMAX;
      };
      const tl = side(0, 2), tr = side(1, 3);
      const k = Math.min(1, dt / TAU);
      S.vl += (tl - S.vl) * k; S.vr += (tr - S.vr) * k;
      const v = (S.vl + S.vr) / 2, w = (S.vr - S.vl) / TRACK;
      S.th += w * dt;
      S.x += v * Math.sin(S.th) * dt; S.z += v * Math.cos(S.th) * dt;
      const dl = S.vl * dt * cpmm(), dr = S.vr * dt * cpmm();
      S.enc[0] += dl; S.enc[2] += dl; S.enc[1] += dr; S.enc[3] += dr;
    }
    function advance(ms) {
      const end = S.t + ms;
      while (S.t < end) { const d = Math.min(1, end - S.t); step(d / 1000); S.t += d; }
      const last = S.trail[S.trail.length - 1];
      if (Math.hypot(S.x - last[0], S.z - last[1]) > 4) { S.trail.push([S.x, S.z]); if (S.trail.length > 30000) S.trail.splice(0, 5000); }
    }
    function readSensors() {
      const c = Math.cos(S.th), s = Math.sin(S.th);
      for (let i = 0; i < 8; i++) {
        const p = S.sensors[i];
        if (!p) { S.raw[i] = Math.round(15 + Math.random() * 20); continue; }   // ไม่ได้ต่อเซนเซอร์
        // local (x ซ้าย, z หน้า) -> world: forward=(sin,cos), left=(cos,-sin)
        const wx = S.x + p.z * s + p.x * c, wz = S.z + p.z * c - p.x * s;
        const cov = S.field.sample ? S.field.sample(wx, wz) : Math.max(0, Math.min(1, (Fields.LINE / 2 + 3 - S.field.dist(wx, wz)) / 6));
        S.raw[i] = Math.round(RAW_WHITE + (RAW_BLACK - RAW_WHITE) * cov + (Math.random() - 0.5) * 40);
      }
    }

    // ---- เวลาของโปรแกรม: ทุกคำสั่งใช้เวลาเล็กน้อย, delay ใช้ตามจริง แล้วรอให้เวลาจริงตามทัน
    const frame = () => new Promise((r) => (typeof requestAnimationFrame !== 'undefined' && !opts.headless ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
    let myRun = 0, opsSinceYield = 0;
    async function cost(ms) {
      if (myRun !== runId) throw new Stop();
      advance(ms);
      // โปรแกรมที่วนเช็คปุ่มเอง (digitalRead(sw1)) เลิกเช็คแล้ว = ไม่ได้รอปุ่มต่อ
      if (S.pollWait && S.t - S.pollSeen > 60) { S.pollWait = false; S.waiting = null; emit('status', S); }
      if (opts.headless) {
        if (opts.limitMs && S.t > opts.limitMs) throw new Stop();
        if (++opsSinceYield > 5000) { opsSinceYield = 0; await null; }
        return;
      }
      while (true) {
        if (myRun !== runId) throw new Stop();
        if (paused) { await frame(); wall0 = now(); simAtWall0 = S.t; continue; }
        const target = simAtWall0 + (now() - wall0) * S.speed;
        if (S.t <= target + 15) break;
        await frame();
      }
    }
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // ---- คำสั่ง RaptorX4
    const A = {};
    A.raptorBegin = async () => cost(5);
    A.delay = async (ms) => { ms = Math.max(0, +ms || 0); while (ms > 0) { const d = Math.min(ms, 10); await cost(d); ms -= d; } };
    A.delayMicroseconds = async (us) => cost(us / 1000);
    A.millis = () => Math.floor(S.t);
    A.micros = () => Math.floor(S.t * 1000);
    const setM = (ch, pow) => { ch = (ch | 0) - 1; if (ch < 0 || ch > 3) return; pow = clamp(+pow || 0, -100, 100); S.cmd[ch] = pow; S.brake[ch] = pow === 0; };
    A.motor = async (ch, pow) => { setM(ch, pow); await cost(0.02); };
    A.motorStop = async (ch) => { setM(ch, 0); await cost(0.02); };
    A.motorCoast = A.motorStop;
    A.motorRaw = async (ch, v) => { setM(ch, v === 2222 || v === 3333 ? 0 : v / 10); await cost(0.02); };
    A.motorReverse = async () => {};
    A.motorSpeedControl = async () => {};
    A.motorFault = () => false;
    A.driveMotors = async (l1, r1, l2 = 0, r2 = 0) => { setM(1, l1); setM(2, r1); setM(3, l2); setM(4, r2); await cost(0.05); };
    const drive = (l, r) => { setM(1, l); setM(3, l); setM(2, r); setM(4, r); return cost(0.05); };
    A.fd = (s) => drive(s, s);
    A.bk = (s) => drive(-s, -s);
    A.fd2 = (l, r) => drive(l, r);
    A.bk2 = (l, r) => drive(-l, -r);
    A.sl = (s) => drive(-s, s);
    A.sr = (s) => drive(s, -s);
    A.tl = (s) => drive(0, s);
    A.tr = (s) => drive(s, 0);
    A.ao = () => drive(0, 0);
    A.encoder = async (ch) => { await cost(0.02); ch = (ch | 0) - 1; return ch >= 0 && ch < 4 ? Math.round(S.enc[ch] - S.encOff[ch]) : 0; };
    A.encoderReset = async (ch) => { ch |= 0; for (let i = 0; i < 4; i++) if (!ch || ch - 1 === i) S.encOff[i] = S.enc[i]; await cost(0.02); };
    A.encoderReverse = async () => {};
    A.motorSpeed = async (ch) => Math.round(((ch === 2 || ch === 4) ? S.vr : S.vl) * cpmm());
    A.analog = async (ch) => { await cost(0.05); readSensors(); ch |= 0; return ch >= 0 && ch < 8 ? S.raw[ch] : 0; };
    A.digital = async (ch) => ((await A.analog(ch)) > 2000 ? 1 : 0);
    A.analogRead = A.analog;
    A.knob = async () => 2048;
    A.battery = async () => 7.62;
    // line
    let lineBlack = true, lineLast = 0;
    const cal = { min: new Array(8).fill(RAW_WHITE), max: new Array(8).fill(RAW_BLACK) };
    A.lineSetBlack = async (b) => { lineBlack = !!b; };
    A.lineCalibrate = async (ms = 3000) => { cal.min.fill(RAW_WHITE); cal.max.fill(RAW_BLACK); await A.delay(ms); };
    A.lineSetCalibration = async (ch, a, b) => { cal.min[ch] = a; cal.max[ch] = b; };
    A.lineRead = async (ch) => {
      const v = await A.analog(ch);
      let r = clamp(Math.round((v - cal.min[ch]) * 1000 / Math.max(1, cal.max[ch] - cal.min[ch])), 0, 1000);
      return lineBlack ? r : 1000 - r;
    };
    A.linePosition = async () => {
      let sum = 0, wsum = 0, seen = false;
      for (let i = 0; i < 8; i++) { const v = await A.lineRead(i); if (v > 500) seen = true; if (v > 50) { sum += v; wsum += v * i * 1000; } }
      if (!seen || !sum) return lineLast > 0 ? 3500 : -3500;
      lineLast = Math.round(3500 - wsum / sum);
      return lineLast;
    };
    A.lineDetected = async () => { for (let i = 0; i < 8; i++) if ((await A.lineRead(i)) > 500) return true; return false; };
    // servo
    // เซอร์โว S1 = ปล่องหน้า, S2 = ปล่องหลัง: หมุนออกจากท่าพัก >= 40° = ดีดลูกบาศก์ลูกล่างสุดออก
    function setServo(ch, deg) {
      ch |= 0; if (ch < 0 || ch > 6) return;
      deg = clamp(+deg || 0, 0, 180);
      const prev = S.servo[ch];
      S.servo[ch] = deg;
      if (S.robot !== 'mission' || (ch !== 1 && ch !== 2)) return;
      if (S.servoRest[ch] === undefined || prev === null) { S.servoRest[ch] = deg; return; }
      const rest = S.servoRest[ch];
      if (Math.abs(prev - rest) < 20 && Math.abs(deg - rest) >= 40) kick(ch === 1 ? 'front' : 'back');
    }
    function kick(side) {
      S.kickT[side] = S.t;
      if (S.cubes[side] <= 0) return;
      const color = CUBE_COLORS[side][CUBES - S.cubes[side]];
      S.cubes[side]--;
      const d = side === 'front' ? KICK_Z : -KICK_Z;
      S.dropped.push({ x: S.x + Math.sin(S.th) * d, z: S.z + Math.cos(S.th) * d, th: S.th + (Math.random() - .5) * .4, color, side, t: S.t });
      emit('beep', { f: 600, ms: 40 });
    }
    A.servo = async (ch, deg) => { setServo(ch, deg); await cost(0.1); };
    A.servoUs = async (ch, us) => A.servo(ch, (us - 500) / 1900 * 180);
    A.servoOff = async (ch) => { if (ch >= 0 && ch < 7) S.servo[ch] = null; };
    A.servoRange = async () => {}; A.servoEnable = async () => {};
    // buttons, led, sound
    const btn = (k) => async () => { await cost(0.1); return S.btn[k] ? 1 : 0; };
    A.SW_A = btn('A'); A.SW_B = btn('B'); A.SW_OK = btn('OK');
    const waitBtn = (k) => async () => {
      S.waiting = k; emit('status', S);
      while (!S.btn[k]) await A.delay(10);
      while (S.btn[k]) await A.delay(10);
      S.waiting = null; emit('status', S);
    };
    A.waitSW_A = waitBtn('A'); A.waitSW_B = waitBtn('B'); A.waitSW_OK = waitBtn('OK');
    A.led = async (on) => { S.led = !!on; };
    A.beep = async () => { emit('beep', { f: 2000, ms: 80 }); await A.delay(80); };
    A.sound = async (f, ms) => { emit('beep', { f, ms }); await A.delay(ms); };
    A.tone = async (pin, f, ms) => { emit('beep', { f, ms: ms || 200 }); };
    A.noTone = async () => {};
    A.pinMode = async () => {}; A.digitalWrite = async () => {}; A.digitalRead = async (pin) => {
      // ปุ่มของ RaptorX4_OPT: sw1 = 100 (OK), sw2 = 101 (A), swMode = 102 (B)  กด = 0
      const k = { 100: 'OK', 101: 'A', 102: 'B' }[pin];
      await cost(0.05);
      if (!k) return 0;
      if (k === 'OK') { S.pollSeen = S.t; if (!S.waiting) { S.waiting = 'OK'; S.pollWait = true; emit('status', S); } }
      if (S.btn[k]) { if (S.pollWait && k === 'OK') { S.pollWait = false; S.waiting = null; emit('status', S); } return 0; }
      return 1;
    };
    A.sw1 = 100; A.sw2 = 101; A.swMode = 102; A.analogWrite = async () => {};
    // gyro (+ = ซ้าย)
    const yawDeg = () => (S.th - S.yawZero) * 180 / Math.PI;
    A.gyroBegin = async () => { await cost(5); return true; };
    A.gyroReset = async () => { S.yawZero = S.th; await cost(0.5); };
    A.gyroAngle = async () => { await cost(0.5); return yawDeg() + (Math.random() - 0.5) * 0.1; };
    A.gyroYaw = async () => { let a = (await A.gyroAngle()) % 360; if (a > 180) a -= 360; if (a < -180) a += 360; return a; };
    A.gyroPitch = async () => 0; A.gyroRoll = async () => 0; A.gyroReverse = async () => {};
    A.gyroTurn = async (deg, spd = 40) => {
      const target = (await A.gyroAngle()) + deg;
      while (true) {
        const err = target - (await A.gyroAngle());
        if (Math.abs(err) < 1.5) break;
        const s = clamp(Math.trunc(Math.abs(err) * 1.2), 15, spd);
        if (err > 0) await A.sl(s); else await A.sr(s);
      }
      await A.ao();
    };
    A.gyroStraight = async (spd, ms, kp = 2) => {
      const target = await A.gyroAngle(); const t0 = S.t;
      while (S.t - t0 < ms) { const c = Math.trunc((target - (await A.gyroAngle())) * kp); await A.fd2(spd - c, spd + c); }
      await A.ao();
    };
    // ---- Mission (แบบย่อ: ความเร็ว -1000..1000, ระยะเป็นจำนวนนับเอนโค้ดเดอร์, มุม saveAngle ขวา = เพิ่ม)
    const M = { saveAngle: 180, zero: 0, valueSen: 550, lowspeed: 350, last: 0 };
    const angleZ = () => { let a = 1800 - ((S.th - M.zero) * 1800 / Math.PI); return ((a % 3600) + 3600) % 3600; };
    const headErr = (deg) => { let e = deg * 10 - angleZ(); if (e > 1800) e -= 3600; else if (e <= -1800) e += 3600; return e; };
    const Mot = (l, r) => drive(clamp(l / 10, -100, 100), clamp(r / 10, -100, 100));
    const encL = () => S.enc[0] - S.encOff[0], encR = () => S.enc[1] - S.encOff[1], encAvg = () => (encL() + encR()) / 2;
    const resetEnc = () => { for (let i = 0; i < 4; i++) S.encOff[i] = S.enc[i]; };
    let lastE = 0;
    async function forward(speed, back = false) {
      await cost(1);
      const e = headErr(M.saveAngle), kp = speed <= 400 ? 1.5 : 2, kd = speed <= 400 ? 8.5 : 15;
      const pid = (kp * e + kd * (e - lastE)) * 0.3; lastE = e;
      if (!back) await Mot(speed + pid, speed - pid); else await Mot(-(speed - pid), -(speed + pid));
    }
    const ramp = (pos, total, speed) => { const a = total * 0.15; const lo = Math.min(M.lowspeed, speed); if (pos < a) return lo + (speed - lo) * pos / a; if (pos > total - a) return lo + (speed - lo) * (total - pos) / a; return speed; };
    const sen = async (ch) => clamp(Math.round(((await A.analog(ch)) - RAW_WHITE) * 1000 / (RAW_BLACK - RAW_WHITE)), 0, 1000);
    A.BeginEASY32 = async () => { await cost(5); M.zero = S.th; M.saveAngle = 180; };
    A.ResetAngle_Z = async () => { M.zero = S.th; M.saveAngle = 180; };
    A.ReadAngle_Z = async () => { await cost(0.5); return angleZ(); };
    A.CalReset = async () => {}; A.Cal = async () => {};
    A.Analog = sen;
    A.Motor = async (a, b, c, d) => { setM(1, a / 10); setM(2, b / 10); setM(3, c / 10); setM(4, d / 10); await cost(0.05); };
    A.MT = (l, r) => Mot(l, r);
    A.MotorStop = () => Mot(0, 0);
    A.MotorShot = () => Mot(0, 0);
    A.GetEncodeL = async () => Math.round(encL()); A.GetEncodeR = async () => Math.round(encR());
    A.ResetEncoder = async () => resetEnc();
    A.BZ = A.beep;
    A.FFe = async (speed, enc) => { if (enc === undefined) { enc = speed; speed = 800; } resetEnc(); lastE = 0; while (encAvg() < enc) await forward(ramp(encAvg(), enc, speed)); await Mot(0, 0); };
    A.BBe = async (speed, enc) => { if (enc === undefined) { enc = speed; speed = 800; } resetEnc(); lastE = 0; while (-encAvg() < enc) await forward(ramp(-encAvg(), enc, speed), true); await Mot(0, 0); };
    A.FF = async (speed, enc) => {
      await A.FFe(speed, enc);
      while ((await sen(1)) <= M.valueSen) await forward(M.lowspeed);
      while ((await sen(1)) >= M.valueSen) await forward(100, true);
      await A.BBe(120, 450); await A.delay(10);
    };
    A.BB = async (speed, enc) => {
      await A.BBe(speed, enc);
      while ((await sen(4)) <= M.valueSen) await forward(M.lowspeed, true);
      while ((await sen(4)) >= M.valueSen) await forward(100);
      await A.FFe(120, 450); await A.delay(10);
    };
    const addAngle = (d) => { M.saveAngle = ((M.saveAngle + d) % 360 + 360) % 360; };
    async function settle(ms, maxS = 250) {
      const t0 = S.t;
      while (S.t - t0 < ms) {
        const e = headErr(M.saveAngle);
        if (Math.abs(e) < 8) break;
        const s = clamp(Math.abs(e) * 0.6, 80, maxS);
        await Mot(e > 0 ? s : -s, e > 0 ? -s : s);   // e > 0: ต้องหมุนขวา
        await cost(1);
      }
      await Mot(0, 0);
    }
    async function spin(dir) { await Mot(0, 0); await A.delay(60); addAngle(dir * 90); await settle(900, 600); await settle(300, 150); await A.delay(20); }
    A.SpinL = () => spin(-1); A.SpinR = () => spin(1);
    async function turn(dir, back, deg = 90) {
      addAngle(dir * deg);
      const t0 = S.t;
      while (Math.abs(headErr(M.saveAngle)) > 30 && S.t - t0 < 3000) {
        const e = headErr(M.saveAngle), inner = 350, outer = 800;
        const l = e > 0 ? outer : inner, r = e > 0 ? inner : outer;
        if (!back) await Mot(l, r); else await Mot(-r, -l);
        await cost(1);
      }
      lastE = 0;
    }
    A.TurnL = () => turn(-1); A.TurnR = () => turn(1); A.TurnBL = () => turn(-1, true); A.TurnBR = () => turn(1, true);
    A.TurnL45 = (d = 45) => turn(-1, false, d); A.TurnR45 = (d = 45) => turn(1, false, d);
    A.Stop = async (ms) => { const t0 = S.t; await settle(ms, 150); const rest = ms - (S.t - t0); if (rest > 0) await A.delay(rest); };
    A.SetAngle = (ms) => settle(ms);
    // ---- Serial
    let line = '';
    const out = (txt) => { line += txt; let k; while ((k = line.indexOf('\n')) >= 0) { emit('serial', line.slice(0, k)); line = line.slice(k + 1); } };
    const fmt = (v, d) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(d === undefined ? 2 : d) : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    A.Serial = {
      begin: async () => {}, end: async () => {},
      print: async (v, d) => { const s = fmt(v, d); out(s); await cost(0.02 + s.length / 11.5); },   // 115200 baud ≈ 11.5 ตัวอักษร/ms
      println: async (v = '', d) => { const s = fmt(v, d) + '\n'; out(s); await cost(0.02 + s.length / 11.5); },
      printf: async (f, ...a) => { let i = 0; out(String(f).replace(/%[-\d.]*[dfsilu]/g, () => fmt(a[i++]))); },
      available: async () => 0, read: async () => -1, flush: async () => {}, write: async (v) => out(String(v)),
    };
    // ---- ฟังก์ชัน Arduino ทั่วไป
    Object.assign(A, {
      abs: Math.abs, fabs: Math.abs, fabsf: Math.abs, sqrt: Math.sqrt, pow: Math.pow, sin: Math.sin, cos: Math.cos, tan: Math.tan,
      atan: Math.atan, atan2: Math.atan2, floor: Math.floor, ceil: Math.ceil, round: Math.round, log: Math.log, log10: Math.log10, exp: Math.exp,
      fmod: (a, b) => a % b, fmodf: (a, b) => a % b, sq: (x) => x * x, isnan: Number.isNaN,
      min: Math.min, max: Math.max, constrain: clamp, radians: (d) => d * Math.PI / 180, degrees: (r) => r * 180 / Math.PI,
      map: (x, a, b, c, d) => Math.trunc((x - a) * (d - c) / (b - a) + c),
      random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : Math.floor(a + Math.random() * (b - a))),
      randomSeed: () => {}, bitRead: (v, b) => (v >> b) & 1, bit: (b) => 1 << b,
      HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, PI: Math.PI, TWO_PI: Math.PI * 2, HALF_PI: Math.PI / 2,
      A0: 0, A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, A6: 6, A7: 7, RX4_BRAKE: 2222, RX4_COAST: 3333,
      __i: (x) => Math.trunc(+x || 0),
      __arr: (...d) => (d.length > 1 ? Array.from({ length: d[0] }, () => A.__arr(...d.slice(1))) : new Array(d[0] | 0).fill(0)),
      __fill: (a, n) => { while (a.length < n) a.push(0); return a; },
      __y: () => cost(0.01),
      __len: (x) => (Array.isArray(x) || typeof x === 'string' ? x.length : 4),
      __stub: (name) => { skipped.add(name); const f = function () { return 0; }; return new Proxy(f, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : A.__stub(name)), apply: () => 0 }); },
      labs: Math.abs,
    });
    // EASY / Mission เพิ่มเติม
    Object.assign(A, {
      pressSW1: A.SW_OK, pressSW2: A.SW_A, pressMode: A.SW_B, SpeedControl: async () => {}, SetupMotor: A.raptorBegin,
      EncoderLR: async () => {}, SetEncoder: async () => resetEnc(), GetEncodeAvg: async () => Math.round(encAvg()),
      ReadValueSensorEEPROM: async () => {}, SaveValueSensorEEPROM: async () => {}, CaribrateSensor: async () => {}, CalibrateSensor: async () => {},
      ReadAngle_X: async () => 1800, ReadAngle_Y: async () => 1800, ResetAngle_X: async () => {}, ResetAngle_Y: async () => {},
      MPU_RUN: async () => {}, ResetPID: async () => { lastE = 0; }, ResetSpeed: async () => {}, gyroUpdate: async () => {},
      Forward: async (ang, spd) => { M.saveAngle = ang; await forward(spd); }, Backward: async (ang, spd) => { M.saveAngle = ang; await forward(spd, true); },
      SetAngle30: async (kp, kd, ki, mn, mx, to) => settle(to, mx), FFd: async (enc, plus) => { await A.FFe(800, enc); await A.FFe(400, plus); },
      BBd: async (enc, plus) => { await A.BBe(800, enc); await A.BBe(400, plus); },
      TurnL2: (p, d = 90) => turn(-1, false, d), TurnR2: (p, d = 90) => turn(1, false, d), TurnBL2: (p, d = 90) => turn(-1, true, d), TurnBR2: (p, d = 90) => turn(1, true, d),
      TurnBL45: (d = 45) => turn(-1, true, d), TurnBR45: (d = 45) => turn(1, true, d),
    });
    const box = { spd: [0, 400, 600, 700, 900, 900], f: [0, 1800, 4000, 7000, 8800, 11100], b: [0, 2000, 4100, 6300, 8500, 11000] };
    const doSpin = (c) => (c === 'l' || c === 'L' ? A.SpinL() : c === 'r' || c === 'R' ? A.SpinR() : Mot(0, 0));
    A.FSpin = async (n, c, p = 0) => { if (n >= 1 && n <= 5) await A.FFe(box.spd[n], box.f[n] + p); await doSpin(c); };
    A.BSpin = async (n, c, p = 0) => { if (n >= 1 && n <= 5) await A.BBe(box.spd[n], box.b[n] + p); await doSpin(c); };
    A.FFSpin = async (n, c, p = 0) => { if (n >= 1 && n <= 5) await A.FF(box.spd[n], box.f[n] - 600 + p); await doSpin(c); };
    A.BBSpin = async (n, c, p = 0) => { if (n >= 1 && n <= 5) await A.BB(box.spd[n], box.b[n] - 600 + p); await doSpin(c); };
    // ตัวแปรปรับจูนของ Mission ที่โปรแกรมอาจกำหนดค่า (ไม่มีผลในตัวจำลอง)
    for (const k of ['valueSen', 'Angle_Z', 'ValueEncoder_SpinL', 'ValueEncoder_SpinR', 'lowspeed', 'TurnSpeed', 'SpeedMax', 'SpeedBoost', 'Speed_SpinL', 'Speed_SpinR', 'ValueEncoder_TurnL', 'ValueEncoder_TurnR']) A[k] = 0;

    // ---- ไลบรารี RaptorX42350B (บอร์ด RAPTOR 2350B): หุ่นตัวเดิม แต่คำสั่งขับใช้ค่า -1000..1000 และตำแหน่งเส้น -1000 (A0) .. 1000
    function api2350() {
      const m = (v) => (v === 2222 || v === 3333 ? 0 : v / 10);
      const Motor = async (a, b, c, d) => { setM(1, m(a)); setM(2, m(b)); setM(3, m(c)); setM(4, m(d)); await cost(0.05); };
      const nothing = async () => {};
      const half = (f) => async () => Math.round(f() / 2);   // GetEncode นับครึ่งหนึ่งของ x4 เหมือน ZEED32
      const dir = { fd: [1, 1], bk: [-1, -1], sl: [-1, 1], sr: [1, -1] }, go = {};
      for (const [k, [l, r]] of Object.entries(dir)) go[k] = (s) => drive(l * m(s), r * m(s));
      // ไลบรารีนี้นับ A0 เป็นตัวซ้ายสุดของแถบเซนเซอร์ (หุ่นจำลองแบบแถบเรียง A0 จากขวา)
      const plug = (ch) => (S.robot === 'bar' && ch >= 0 && ch < 8 ? 7 - ch : ch);
      const analog = (ch) => A.analog(plug(ch | 0));
      return { ...A, ...go, Motor,
        analog, digital: async (ch) => ((await analog(ch)) > 1500 ? 1 : 0), Analog: (ch) => A.Analog(plug(ch | 0)),
        motor: async (ch, v, c, d) => { if (c !== undefined) return Motor(ch, v, c, d); setM(ch, m(v)); await cost(0.02); },
        MT: (l, r) => drive(m(l), m(r)), fd2: (l, r) => drive(m(l), m(r)), bk2: (l, r) => drive(-m(l), -m(r)),
        linePosition: async (n = 8) => {
          let sum = 0, w = 0, seen = false;
          for (let i = 0; i < n; i++) { const v = await A.lineRead(plug(i)); if (v > 400) seen = true; if (v > 80) { sum += v; w += v * i; } }
          if (!seen) return lineLast < 0 ? -1000 : 1000;
          return (lineLast = Math.round(w * 2000 / (sum * (n - 1)) - 1000));
        },
        CalibrateLine: async (n, ms = 4000) => A.lineCalibrate(ms),
        GetEncodeL: half(encL), GetEncodeR: half(encR), GetEncodeAvg: half(encAvg),
        BeginRaptor: A.BeginEASY32, SetupGyro: async () => true, gyroOK: async () => true, beginADC: nothing, SetupServo: nothing,
        Servo: A.servo, SW1: A.waitSW_OK, SW2: A.waitSW_A, BZ: async (n = 1, ms = 80) => { for (let i = 0; i < n; i++) { await A.sound(2000, ms); await A.delay(50); } },
        motorVoltage: nothing, motorCounts: nothing, motorRated: nothing, motorPID: nothing, motorRamp: nothing,
        motorRPM: async (ch) => Math.round((await A.motorSpeed(ch)) * 60 / S.cpr), batteryCells: async () => 2, batteryLow: async () => false,
      };
    }

    // ---- รันโปรแกรม
    async function run(src) {
      stop();
      reset();
      skipped.clear();
      const api = /^\s*#\s*include\s*[<"]RaptorX42350B/m.test(src) ? api2350() : A;
      const b = Tr.build(src, Object.keys(api));
      if (b.error) { S.status = 'error'; S.error = 'แปลงโค้ดเพื่อจำลองไม่ได้: ' + b.error.message + (b.warn.length ? ' — ' + b.warn.join(', ') : ''); emit('status', S); return { error: S.error, js: b.js }; }
      S.skipped = b.stubs || [];
      // เลือกหุ่นตามโค้ด: Mission -> หุ่นภารกิจ, ใช้คำสั่งตามเส้น -> หุ่นแถบ 8 ตัว
      if (b.headers.some((h) => /Mission|EASY/.test(h))) setRobot('mission');
      else if (/\b(linePosition|lineRead|lineDetected|lineCalibrate|lineFollow)\s*\(/.test(src)) setRobot('bar');
      myRun = ++runId; wall0 = now(); simAtWall0 = 0; paused = false;
      S.status = 'running'; emit('status', S);
      try {
        const prog = await b.fn(api);
        if (!prog.setup && !prog.loop) throw new Error('ไม่พบฟังก์ชัน setup() หรือ loop()');
        if (prog.WF) Object.assign(A, { WF: prog.WF, WB: prog.WB, DF: prog.DF, DB: prog.DB });
        if (prog.setup) await prog.setup();
        if (prog.loop) while (true) { await prog.loop(); await cost(0.05); }
        S.status = 'done';
      } catch (e) {
        if (e instanceof Stop) { if (myRun === runId) S.status = opts.headless ? 'done' : 'stopped'; }
        else { S.status = 'error'; S.error = thaiError(e); }
      }
      S.cmd.fill(0); S.vl = S.vr = 0; S.waiting = null;
      if (myRun === runId) emit('status', S);
      return { error: S.error, js: b.js };
    }
    function stop() { runId++; S.cmd.fill(0); S.waiting = null; if (S.status === 'running') { S.status = 'stopped'; emit('status', S); } }
    function setPaused(p) { paused = !!p; }
    function thaiError(e) {
      const m = String(e && e.message || e);
      let r = m.match(/^(\S+) is not defined/);
      if (r) return `ไม่รู้จัก "${r[1]}" — คำสั่งนี้อาจยังไม่มีในตัวจำลอง หรือพิมพ์ชื่อผิด`;
      r = m.match(/^(\S+) is not a function/);
      if (r) return `"${r[1]}" ไม่ใช่ฟังก์ชันในตัวจำลอง`;
      return 'โปรแกรมหยุดเพราะผิดพลาด: ' + m;
    }
    // คำสั่งจากแท็บค่าสด (เมื่อไม่มีโปรแกรมรัน): M<ch> <pow>, S<ch> <deg>, STOP, BEEP, Z
    function direct(cmd) {
      if (S.status === 'running') return false;
      let m;
      if ((m = cmd.match(/^M(\d)\s+(-?\d+)/))) setM(+m[1], +m[2]);
      else if ((m = cmd.match(/^S(\d)\s+(\d+)/))) setServo(+m[1], +m[2]);
      else if (cmd === 'STOP') S.cmd.fill(0);
      else if (cmd === 'BEEP') emit('beep', { f: 2000, ms: 80 });
      else if (cmd === 'Z') S.yawZero = S.th;
      return true;
    }
    function press(k, down) { S.btn[k] = down ? 1 : 0; }
    // ให้ view เดินฟิสิกส์ต่อเมื่อโปรแกรมไม่ได้รัน (หุ่นค่อย ๆ หยุด)
    function idle(dtMs) { if (S.status !== 'running') { advance(Math.min(dtMs, 50)); readSensors(); } }

    reset();
    return { S, run, stop, setCPR: (n) => { if (n >= 50 && n <= 20000) S.cpr = n; }, setRobot, kick, direct, place, moveTo, setStart, reset, setField, setPaused, press, idle, readSensors, on: (k, f) => listeners[k].push(f), api: A, consts: { WHEEL_R, TRACK, CPMM, BAR, MISSION, CUBES, CUBE_COLORS } };
  }

  const api = { createSim };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RX4Sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
