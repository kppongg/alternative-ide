// ภาพ 3 มิติของตัวจำลอง (three.js) — โมเดลหุ่นจาก apbot/sim, บอร์ดจริงจาก KiCad (board.glb)
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './jsm/GLTFLoader.js';
import { OrbitControls } from './jsm/OrbitControls.js';

function buildRobot(scene) {
// ---------------------------------------------------------------- robot (local: +Z = front, +Y = up, ground y = 0)
const robot = new THREE.Group(); scene.add(robot);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: .05, ...o });
const add = (mesh, parent = robot) => { mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };

const WHEEL_R = 21.5, WHEEL_W = 20, AXLE_Y = WHEEL_R;
const PLATE_W = 94, PLATE_L = 132, PLATE_T = 4, PLATE_Y = 27;           // plate bottom y
const RISER = 16;                                                        // white printed riser under the board
const BOARD_Y = PLATE_Y + PLATE_T + RISER;                               // board bottom
const RED = 0xd8261c, YEL = 0xf2c418, WHITE = 0xf1f1ec;
const plastic = (c) => mat(c, { roughness: .62, metalness: 0 });
// red printed chassis: centre body between the wheels + full-width bumpers front and rear
{
  const sh = new THREE.Shape(), w = PLATE_W / 2, l = PLATE_L / 2 + 4, bw = 66, r = 6;
  const pts = [[-w, -l + 14], [-bw, -l + 14], [-bw, -l + r], [-bw + r, -l], [bw - r, -l], [bw, -l + r], [bw, -l + 14], [w, -l + 14],
    [w, l - 14], [bw, l - 14], [bw, l - r], [bw - r, l], [-bw + r, l], [-bw, l - r], [-bw, l - 14], [-w, l - 14]];
  sh.moveTo(...pts[0]); pts.slice(1).forEach((p) => sh.lineTo(...p)); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: PLATE_T, bevelEnabled: true, bevelSize: .8, bevelThickness: .8, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2); geo.translate(0, PLATE_Y + PLATE_T, 0);
  add(new THREE.Mesh(geo, plastic(RED)));
  // side rails under the plate that hold the motors
  for (const s of [-1, 1]) { const rail = add(new THREE.Mesh(new THREE.BoxGeometry(6, 12, 104), plastic(RED))); rail.position.set(s * 40, PLATE_Y - 5, 0); }
  // white riser block the board sits on, with a lighter top lip
  const base = add(new THREE.Mesh(new THREE.BoxGeometry(66, RISER, 70), plastic(WHITE))); base.position.set(0, PLATE_Y + PLATE_T + RISER / 2, -2);
  for (const [bx, by] of [[2.95, 3.0], [68.05, 3.0], [2.95, 74.75], [68.05, 74.75]]) {
    const s = add(new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, RISER, 10), plastic(WHITE)));
    s.position.set(bx - 35.5, PLATE_Y + PLATE_T + RISER / 2, by - 41.5);
  }
}
// yellow printed chimneys on the centre line, front and back. Each holds a stack of 2 cm cubes;
// its servo swings a kicker arm at the bottom that pushes the lowest cube out (front: S1 out the front, back: S2 out the back)
const TOWER_Z = 60, TW = 26, TH = 68, TT = 2.4, CUBE = 20;
const towers = {};
function tower(side) {
  const dir = side === 'front' ? 1 : -1;
  const g = new THREE.Group(); g.position.set(0, PLATE_Y + PLATE_T, dir * TOWER_Z); robot.add(g);
  const Y = plastic(YEL), o = TW / 2 - TT / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(TT * 1.5, TH, TT * 1.5), Y), g); p.position.set(sx * o, TH / 2, sz * o); }
  // bands: sides full; outer face starts above the cube exit slot (bottom 22 mm open)
  for (const y of [CUBE + 4, TH * .62, TH - TT / 2]) {
    for (const sx of [-1, 1]) { const b = add(new THREE.Mesh(new THREE.BoxGeometry(TT, 5, TW), Y), g); b.position.set(sx * o, y, 0); }
    for (const sz of [-1, 1]) { const b = add(new THREE.Mesh(new THREE.BoxGeometry(TW, 5, TT), Y), g); b.position.set(0, y, sz * o); }
  }
  for (const sx of [-1, 1]) { const b = add(new THREE.Mesh(new THREE.BoxGeometry(TT, 4, TW), Y), g); b.position.set(sx * o, 2, 0); }
  const back = add(new THREE.Mesh(new THREE.BoxGeometry(TW, 4, TT), Y), g); back.position.set(0, 2, -dir * o);
  // servo on the tower's left side, horn on top driving the kicker shaft
  const sv = add(new THREE.Mesh(new THREE.BoxGeometry(12.5, 23, 23), mat(0x1c4f9c, { roughness: .5 })), g); sv.position.set(TW / 2 + 7, 11.5, 0);
  const lab = add(new THREE.Mesh(new THREE.BoxGeometry(12.6, 6, 23.1), mat(0xffffff)), g); lab.position.set(TW / 2 + 7, 17, 0);
  // kicker: pivots on a vertical shaft at the inner back corner; rest = flat along the back wall
  const pivot = new THREE.Group(); pivot.position.set(TW / 2 - 3, 6, -dir * (TW / 2 - 4)); g.add(pivot);
  const arm = add(new THREE.Mesh(new THREE.BoxGeometry(TW - 6, 8, 2.2), mat(0xf5f5f5, { roughness: .4 })), pivot); arm.position.set(-(TW - 6) / 2, 0, 0);
  const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 10, 12), mat(0xffffff)), pivot);
  // cube stack
  const cubes = [];
  for (let k = 0; k < 3; k++) { const c = add(new THREE.Mesh(new THREE.BoxGeometry(CUBE - .6, CUBE - .6, CUBE - .6), mat((side === 'front' ? [0xe53935, 0x1e88e5, 0x43a047] : [0xfdd835, 0x8e24aa, 0xfb8c00])[k], { roughness: .45 })), g); c.position.set(0, 4 + CUBE / 2 + k * CUBE, 0); cubes.push(c); }
  towers[side] = { g, pivot, cubes, dir };
}
tower('front'); tower('back');
// N20 gear motors + wheels: 2 per side, axle across X
const wheels = { L: [], R: [] };
const tyreTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#8f9be0'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#7f8bd2'; for (let i = 0; i < 256; i += 16) g.fillRect(i, 0, 6, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
for (const side of [-1, 1]) for (const z of [-40, 40]) {
  const m = new THREE.Group(); robot.add(m);
  const body = add(new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 15, 20), mat(0xb8bcc2, { metalness: .85, roughness: .3 })), m);
  body.rotation.z = Math.PI / 2; body.position.set(side * 28, AXLE_Y + 1, z);
  const gear = add(new THREE.Mesh(new THREE.BoxGeometry(9.3, 10, 12), mat(0xd9b44a, { metalness: .7, roughness: .35 })), m);
  gear.position.set(side * 40, AXLE_Y + 1, z);
  const clamp = add(new THREE.Mesh(new THREE.BoxGeometry(14, 6, 15), plastic(RED)), m); clamp.position.set(side * 34, AXLE_Y + 8, z);
  const wheel = new THREE.Group(); wheel.position.set(side * (PLATE_W / 2 + WHEEL_W / 2 + 4), AXLE_Y, z); robot.add(wheel);
  const tyre = add(new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, WHEEL_W, 48, 1, true), new THREE.MeshStandardMaterial({ map: tyreTex, roughness: .9, side: THREE.DoubleSide })), wheel);
  tyre.rotation.z = Math.PI / 2;
  for (const f of [-1, 1]) {
    const wall = add(new THREE.Mesh(new THREE.RingGeometry(WHEEL_R - 6.5, WHEEL_R, 40), mat(0x8f9be0, { roughness: .9, side: THREE.DoubleSide })), wheel);
    wall.rotation.y = Math.PI / 2; wall.position.x = f * WHEEL_W / 2;
    // silver hub set into the tyre, with 3 holes so the spin shows
    const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R - 6.5, WHEEL_R - 6.5, 2, 32), mat(0xc9ccd2, { metalness: .9, roughness: .25 })), wheel);
    hub.rotation.z = Math.PI / 2; hub.position.x = f * (WHEEL_W / 2 - 1.5);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3, hole = add(new THREE.Mesh(new THREE.CircleGeometry(2.2, 16), mat(0x2a2c30, { side: THREE.DoubleSide })), wheel);
      hole.rotation.y = Math.PI / 2; hole.position.set(f * (WHEEL_W / 2 - .4), Math.sin(a) * 8, Math.cos(a) * 8);
    }
    const cap = add(new THREE.Mesh(new THREE.CircleGeometry(3, 16), mat(0x8a8e96, { metalness: .9, roughness: .3, side: THREE.DoubleSide })), wheel);
    cap.rotation.y = Math.PI / 2; cap.position.x = f * (WHEEL_W / 2 - .3);
  }
  wheels[side < 0 ? 'R' : 'L'].push(wheel);   // robot faces +Z, so local +X is its left
}
// 2S LiPo under the plate
{
  const b = add(new THREE.Mesh(new THREE.BoxGeometry(60, 14, 32), mat(0x2457a6, { roughness: .4 })));
  b.position.set(0, PLATE_Y - 8, 0);
}
// line sensor bar (robot "bar"): 8 sensors at 8.5 mm pitch, 6 mm above the floor
const SENS_Z = PLATE_L / 2 + 6, SENS = [];
const barGroup = new THREE.Group(); robot.add(barGroup);
const missionGroup = new THREE.Group(); robot.add(missionGroup);
function wire(points, color, r = .55, parent = robot) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 6, false), mat(color, { roughness: .6 })), parent);
}
const bx = x => x - 35.5, bz = y => y - 41.5, TOP = BOARD_Y + 1.6;
{
  const G = barGroup;
  const bar = add(new THREE.Mesh(new THREE.BoxGeometry(78, 1.6, 14), mat(0x1e7a34)), G);
  bar.position.set(0, 9, SENS_Z);
  for (const x of [-30, 30]) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(5, PLATE_Y - 9, 5), plastic(RED)), G); p.position.set(x, (PLATE_Y + 9) / 2, SENS_Z); }
  for (let k = 0; k < 8; k++) {
    const x = (k - 3.5) * 8.5;
    const s = add(new THREE.Mesh(new THREE.BoxGeometry(6, 5, 10), mat(0x111111)), G); s.position.set(x, 6, SENS_Z);
    const led = add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 2.2), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000 })), G); led.position.set(x, 10.4, SENS_Z - 3.5);
    SENS.push({ x, led, ch: k });
    const jx = bx(3.44 + 8.5 * k), jz = bz(79.85);
    ['#e8c547', '#d43a2f', '#222'].forEach((c, i) => {
      const off = (i - 1) * 1.3;
      wire([[x + off, 13, SENS_Z + 5], [x + off, 20, SENS_Z + 8], [jx + 2 * i, TOP + 14, jz + 14], [jx + 2 * i, TOP + 8, jz]], c, .5, G);
    });
  }
}
// mission robot: one small sensor PCB screwed under the base plate at the front (A1) and one at the back (A4),
// looking straight down through the plate to read the floor (black line / green zone)
const MSENS = [], MSENS_Z = 52;
for (const [ch, dir] of [[1, 1], [4, -1]]) {
  const G = missionGroup, z = dir * MSENS_Z, yb = PLATE_Y;                       // underside of the plate
  const spacer = add(new THREE.Mesh(new THREE.BoxGeometry(12, 2, 18), mat(0x222222)), G); spacer.position.set(0, yb - 1, z);
  const pcb = add(new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 22), mat(0x1e7a34, { roughness: .5 })), G); pcb.position.set(0, yb - 2.8, z);
  for (const sz of [-1, 1]) { const sc = add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.2, 12), mat(0xc0c4ca, { metalness: .8, roughness: .3 })), G); sc.position.set(0, yb - 4, z + sz * 8.5); }
  // emitter (white) + receiver (black) facing the floor
  const em = add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x99aaff, emissiveIntensity: .6 })), G); em.position.set(0, yb - 5, z + dir * 2.6);
  const rx = add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3, 14), mat(0x111111)), G); rx.position.set(0, yb - 5, z - dir * 2.6);
  const led = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, .8, 1), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000 })), G); led.position.set(5, yb - 4, z - dir * 7);
  const hdr = add(new THREE.Mesh(new THREE.BoxGeometry(7, 2.5, 2.6), mat(0xeeeeee)), G); hdr.position.set(0, yb - 5, z - dir * 9.5);
  MSENS.push({ ch, led });
  // cable: out of the header, up through a slot in the plate, to J4x on the board
  const jx = bx(3.44 + 8.5 * ch), jz = bz(79.85);
  ['#e8c547', '#d43a2f', '#222'].forEach((c, i) => {
    const off = (i - 1) * 1.3;
    wire([[off, yb - 6, z - dir * 11], [off, yb - 4, z - dir * 15], [off + 10, PLATE_Y + PLATE_T + 2, z - dir * 17], [jx + 2 * i - 4, TOP + 18, dir > 0 ? jz + 12 : jz - 30], [jx + 2 * i, TOP + 8, jz]], c, .5, G);
  });
}
// motor cables (6-wire ZH) to J21-J24 on the board's left column; battery lead to J1
{
  const enc = [[7.85, 19.9], [7.85, 39.9], [7.85, 59.9], [7.85, 79.9]];
  const mot = [[-1, -40], [-1, 40], [1, -40], [1, 40]];       // M1..M4 -> (side, z) of the motor (sim assumption)
  mot.forEach(([side, z], n) => {
    const [ex, ey] = enc[[0, 3, 1, 2][n]];
    ['#c8102e', '#111', '#2b7de9', '#2fa84f', '#f0a020', '#eeeeee'].forEach((c, i) => {
      const o = (i - 2.5) * 1.1;
      wire([[side * 34, AXLE_Y + 10, z + o], [side * 34, PLATE_Y + 12, z * .8 + o], [bx(ex) - 6, TOP + 12, bz(ey) + o * .3], [bx(ex), TOP + 6, bz(ey) + o * .5]], c, .42);
    });
  });
  wire([[-8, PLATE_Y - 9, -17], [-30, PLATE_Y + 4, -60], [bx(9.2), TOP + 18, bz(3.5) - 14], [bx(9.2), TOP + 9, bz(3.5)]], '#c8102e', 1.1);
  wire([[-4, PLATE_Y - 9, -17], [-26, PLATE_Y + 4, -62], [bx(14.2), TOP + 18, bz(3.5) - 14], [bx(14.2), TOP + 9, bz(3.5)]], '#111', 1.1);
  const xt = add(new THREE.Mesh(new THREE.BoxGeometry(11, 9, 6), mat(0xe8c547))); xt.position.set(bx(11.7), TOP + 9.5, bz(3.5));
}
// OLED module on M2 standoffs over H5-H8 (hole centres 29.2 x 42.2, header J4 at its top edge)
let oledCtx, oledTex;
{
  const cx = bx((25.1 + 54.3) / 2), cz = bz((12.5 + 54.7) / 2), y = TOP + 12;
  const pcb = add(new THREE.Mesh(new THREE.BoxGeometry(33.9, 1.2, 46.9), mat(0x1d4f91)));
  pcb.position.set(cx, y, cz);
  for (const [hx, hy] of [[25.1, 12.5], [54.3, 12.5], [25.1, 54.7], [54.3, 54.7]]) {
    const s = add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 11.4, 6), mat(0xf2f2f2, { roughness: .6 }))); s.position.set(bx(hx), TOP + 5.7, bz(hy));
  }
  const c = document.createElement('canvas'); c.width = c.height = 256; oledCtx = c.getContext('2d');
  oledTex = new THREE.CanvasTexture(c); oledTex.colorSpace = THREE.SRGBColorSpace;
  const scr = add(new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: oledTex })));
  scr.rotation.x = -Math.PI / 2; scr.rotation.z = Math.PI;      // readable from the back of the robot
  scr.position.set(cx, y + .9, cz + 2);
  const bez = add(new THREE.Mesh(new THREE.BoxGeometry(32, .5, 36), mat(0x050505, { roughness: .2 }))); bez.position.set(cx, y + .5, cz + 2);
}
  const board = new THREE.Group(); robot.add(board);
  return { robot, wheels, SENS, MSENS, towers, barGroup, missionGroup, board, BOARD_Y, oledCtx, oledTex, add, mat };
}

// ---------------------------------------------------------------- หน้าจอจำลอง
const Fields = window.RX4Fields;
const UI = `
<div class="sim-bar">
  <button class="btn primary" data-a="run"><svg viewBox="0 0 16 16" width="13" height="13"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>รันโปรแกรม</button>
  <button class="btn" data-a="stop" disabled><svg viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor"/></svg>หยุด</button>
  <button class="btn" data-a="reset" title="วางหุ่นกลับที่จุดเริ่ม">วางหุ่นใหม่</button>
  <span class="sim-sep"></span>
  <label class="sim-lab">หุ่น <select data-a="robot"><option value="mission">ภารกิจ</option><option value="bar">ตามเส้น 8 ตัว</option></select></label>
  <label class="sim-lab" title="จำนวนนับเอนโค้ดเดอร์ต่อล้อหมุน 1 รอบของหุ่นจริง ตั้งให้ตรงแล้วระยะ encoder ในโค้ดจะวิ่งได้ระยะเท่าหุ่นจริง">เอนโค้ดเดอร์/รอบล้อ <input data-a="cpr" type="number" min="50" max="20000" step="10" style="width:64px"></label>
  <label class="sim-lab">สนาม <select data-a="field"></select></label>
  <label class="sim-lab" data-a="startlab" hidden>เริ่มช่อง <select data-a="start"></select></label>
  <button class="btn small" data-a="route" hidden title="ใส่ลำดับช่อง เช่น 1-3-4-5-7-6-8-2 แล้วสร้างคำสั่งใส่ชุดคำสั่ง SET">วางเส้นทาง…</button>
  <button class="btn ghost" data-a="import" title="นำเข้ารูปลายสนามของตัวเอง (PNG / JPEG)">นำเข้า…</button>
  <input type="file" data-a="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden>
  <label class="sim-lab">ความเร็ว <select data-a="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
  <span class="sim-sep"></span>
  <div class="sim-cams"><button data-cam="chase" class="on" title="กล้องตามหุ่น">ตาม</button><button data-cam="top" title="มองจากด้านบน">บน</button><button data-cam="orbit" title="ลากเมาส์หมุนดูเอง">หมุน</button><button data-cam="close" title="ซูมดูหุ่นใกล้ ๆ">ซูม</button></div>
  <button class="btn ghost" data-a="trail" title="ลบเส้นทางที่หุ่นวิ่ง">ล้างรอย</button>
</div>
<div class="sim-stage">
  <canvas class="sim-canvas"></canvas>
  <div class="sim-load">กำลังโหลดโมเดลบอร์ด…</div>
  <div class="sim-msg" hidden></div>
  <form class="sim-import" hidden>
    <b>นำเข้าลายสนาม</b><span class="sim-imp-name"></span>
    <label>กว้าง <input type="number" name="w" min="10" max="1000" step="1" value="120"> ซม.</label>
    <label>ยาว <input type="number" name="h" min="10" max="1000" step="1" value="120"> ซม.</label>
    <small>หุ่นจะเริ่มที่กลางขอบล่างของรูป หันขึ้น · คลิกขวาค้างแล้วลากบนพื้นเพื่อย้ายและหมุนหุ่นได้</small>
    <div><button class="btn primary" type="submit">ใช้สนามนี้</button><button class="btn" type="button" data-a="impcancel">ยกเลิก</button></div>
  </form>
  <div class="sim-tip">คลิกขวาค้างแล้วลากบนพื้น = ย้ายและหมุนหุ่น</div>
  <div class="sim-hud">
    <div class="row"><span>สถานะ</span><b data-h="status">พร้อม</b></div>
    <div class="row"><span>เวลา</span><b data-h="time">0.0 s</b></div>
    <div class="row"><span>มุมไจโร</span><b data-h="yaw">0°</b></div>
    <div class="row"><span>มอเตอร์ ซ้าย / ขวา</span><b data-h="mot">0 / 0 %</b></div>
    <div class="row"><span>เอนโค้ดเดอร์ E1 / E2</span><b data-h="enc">0 / 0</b></div>
    <div class="sim-sens" data-h="sens"></div>
    <div class="row servo"><span>เซอร์โว</span><b data-h="servo">—</b></div>
    <div class="row"><span>ลูกบาศก์ในปล่อง หน้า / หลัง</span><b data-h="cubes">3 / 3</b></div>
  </div>
  <div class="sim-btns">
    <div class="sim-wait" hidden>กดปุ่ม <b>OK</b> บนหุ่น</div>
    <button data-b="A">A</button><button data-b="B">B</button><button data-b="OK" class="ok">OK</button>
  </div>
</div>`;

function floorTexture(field) {
  if (field.image) { const t = new THREE.Texture(field.image); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }
  const px = 2, cv = document.createElement('canvas');
  cv.width = field.w / px; cv.height = field.h / px;
  const g = cv.getContext('2d');
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 1;
  for (let x = 0; x < cv.width; x += 100 / px) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, cv.height); g.stroke(); }
  for (let y = 0; y < cv.height; y += 100 / px) { g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke(); }
  field.draw(g, px);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

export function mount(el, sim) {
  el.innerHTML = UI;
  const $ = (q) => el.querySelector(q);
  const canvas = $('.sim-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1e23);
  scene.fog = new THREE.Fog(0x1b1e23, 3500, 8000);
  const camera = new THREE.PerspectiveCamera(40, 1, 5, 20000);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 2000 });
  sun.shadow.bias = -0.0004; scene.add(sun, sun.target);

  // พื้นสนาม
  let floor, table;
  function setFloor(field) {
    if (floor) { scene.remove(floor, table); floor.material.map.dispose(); }
    floor = new THREE.Mesh(new THREE.PlaneGeometry(field.w, field.h), new THREE.MeshStandardMaterial({ map: floorTexture(field), roughness: .92 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    table = new THREE.Mesh(new THREE.BoxGeometry(field.w + 80, 40, field.h + 80), new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: .8 }));
    table.position.y = -20.5; table.receiveShadow = true;
    scene.add(floor, table);
  }
  const R = buildRobot(scene);
  // จุดเซนเซอร์ (สีแดงเมื่อเห็นเส้น)
  const dots = [];
  for (let i = 0; i < 8; i++) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(3.2, 16), new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: .9 }));
    d.rotation.x = -Math.PI / 2; d.position.y = 0.6; R.robot.add(d); dots.push(d);
  }
  // รอยทาง
  const MAXP = 30000, trailPos = new Float32Array(MAXP * 3);
  const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xF5A623 }));
  trail.frustumCulled = false; scene.add(trail);
  let trailN = -1, trailRef = null;
  // บอร์ดจริง
  new GLTFLoader().load('sim/board.glb', (g) => {
    const m = g.scene; m.scale.setScalar(1000); m.position.set(-135.5, R.BOARD_Y, -101.5);
    m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    R.board.add(m); $('.sim-load').remove();
  }, undefined, (e) => { $('.sim-load').textContent = 'โหลดโมเดลบอร์ดไม่ได้ (' + (e.message || e) + ') — ยังจำลองได้ตามปกติ'; });

  // เสียงบี๊บ
  let actx;
  sim.on('beep', ({ f, ms }) => {
    try {
      actx = actx || new AudioContext();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.value = f; g.gain.value = 0.05;
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + Math.min(ms, 1500) / 1000);
    } catch (e) { /* ไม่มีเสียงก็ไม่เป็นไร */ }
  });

  // ---- ปุ่มต่าง ๆ
  const fieldSel = $('[data-a="field"]');
  const cprIn = $('[data-a="cpr"]');
  try { const c = +localStorage.getItem('altide.simCPR'); if (c) sim.setCPR(c); } catch (e) {}
  cprIn.value = sim.S.cpr;
  cprIn.onchange = () => { sim.setCPR(+cprIn.value); cprIn.value = sim.S.cpr; try { localStorage.setItem('altide.simCPR', sim.S.cpr); } catch (e) {} };
  const robotSel = $('[data-a="robot"]');
  robotSel.value = sim.S.robot;
  robotSel.onchange = () => { if (sim.S.status === 'running') sim.stop(); sim.setRobot(robotSel.value); sim.reset(); };
  for (const f of Fields.list) fieldSel.add(new Option(f.name, f.id));
  fieldSel.value = sim.S.field.id;
  setFloor(sim.S.field);
  controls.mouseButtons.RIGHT = -1;
  // ---- คลิกขวาค้างแล้วลาก: ย้ายหุ่นไปจุดนั้น และหันไปทางที่ลาก
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const floorAt = (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const p = new THREE.Vector3(); return ray.ray.intersectPlane(plane, p) ? p : null;
  };
  let placing = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    if (sim.S.status === 'running' && !sim.S.waiting) { api.message('ย้ายหุ่นได้ตอนโปรแกรมหยุด หรือตอนรอปุ่ม', 'warn'); setTimeout(() => api.message(''), 2500); return; }
    const p = floorAt(e); if (!p) return;
    placing = p; canvas.setPointerCapture(e.pointerId);
    sim.moveTo(p.x, p.z, sim.S.th);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!placing) return;
    const p = floorAt(e); if (!p) return;
    const dx = p.x - placing.x, dz = p.z - placing.z;
    if (Math.hypot(dx, dz) > 25) sim.moveTo(placing.x, placing.z, Math.atan2(dx, dz));
  });
  canvas.addEventListener('pointerup', (e) => { if (e.button === 2 && placing) { placing = null; sim.setStart(); startSel.value = ''; } });
  let camMode = 'chase';
  const api = { onRun: null, visible: false };
  $('[data-a="run"]').onclick = () => api.onRun && api.onRun();
  $('[data-a="stop"]').onclick = () => sim.stop();
  $('[data-a="reset"]').onclick = () => { if (sim.S.status === 'running' && sim.S.waiting) sim.place(); else { sim.stop(); sim.reset(); } snapCam(); };
  $('[data-a="trail"]').onclick = () => { sim.S.trail = [[sim.S.x, sim.S.z]]; };
  async function useField(id) {
    const f = Fields.byId[id]; if (!f) return;
    sim.stop();
    try { if (f.load) await f.load(); } catch (e) { api.message(e.message, 'error'); return; }
    fieldSel.value = id; sim.setField(id); setFloor(sim.S.field); fillStarts(f); snapCam();
    try { localStorage.setItem('altide.simField', id); } catch (e) {}
  }
  // ---- เลือกช่องเริ่ม (สนามที่มีช่องหมายเลข)
  { const hud = $('.sim-hud'); if (innerWidth <= 900) hud.classList.add('mini'); hud.title = 'แตะเพื่อย่อ/ขยาย'; hud.addEventListener('click', () => hud.classList.toggle('mini')); }
  const startSel = $('[data-a="start"]'), startLab = $('[data-a="startlab"]');
  $('[data-a="route"]').onclick = () => { if (window.routeDialog) window.routeDialog(); };
  function fillStarts(f) {
    const keys = f.starts ? Object.keys(f.starts) : [];
    startLab.hidden = !keys.length; $('[data-a="route"]').hidden = f.id !== 'zone8';
    startSel.innerHTML = keys.map((k) => `<option value="${k}">ช่อง ${k}</option>`).join('') + '<option value="" hidden>ที่วางเอง</option>';
    if (!keys.length) return;
    let k = null; try { k = localStorage.getItem('altide.simStart.' + f.id); } catch (e) {}
    if (k && f.starts[k]) useStart(k); else { const hit = keys.find((n) => f.starts[n].x === f.start.x && f.starts[n].z === f.start.z); startSel.value = hit || ''; }
  }
  function useStart(k) {
    const f = sim.S.field, st = f.starts && f.starts[k]; if (!st) return;
    if (sim.S.status === 'running' && !sim.S.waiting) sim.stop();
    f.start = { ...st }; startSel.value = k;
    if (sim.S.status === 'running') sim.place(); else sim.moveTo(st.x, st.z, st.th);
    try { localStorage.setItem('altide.simStart.' + f.id, k); } catch (e) {}
    snapCam();
  }
  startSel.onchange = () => useStart(startSel.value);
  api.useStart = useStart;
  api.setCPR = (n) => { cprIn.value = n; cprIn.onchange(); };
  api.useField = useField;
  fieldSel.onchange = () => useField(fieldSel.value);
  // ---- นำเข้าลายสนาม (PNG / JPEG) เก็บไว้ในเครื่องเพื่อใช้ครั้งหน้า
  const SAVED = 'altide.simFields';
  const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED) || '[]'); } catch (e) { return []; } };
  function addImported(o) {
    const f = Fields.add(Fields.imageField({ id: o.id, name: o.name, src: o.src, w: o.w, h: o.h }));
    if (![...fieldSel.options].some((x) => x.value === o.id)) fieldSel.add(new Option(o.name, o.id));
    return f;
  }
  loadSaved().forEach(addImported);
  const form = $('.sim-import'), fileIn = $('[data-a="file"]');
  let pending = null;
  $('[data-a="import"]').onclick = () => { fileIn.value = ''; fileIn.click(); };
  fileIn.onchange = () => {
    const file = fileIn.files[0]; if (!file) return;
    if (!/\.(png|jpe?g)$/i.test(file.name)) { api.message('รับเฉพาะไฟล์ .png .jpg .jpeg', 'error'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        // ย่อรูปใหญ่ให้เหลือด้านยาวไม่เกิน 2400 px เพื่อเก็บในเครื่องได้
        const k = Math.min(1, 2400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        pending = { name: file.name.replace(/\.[^.]+$/, ''), src: c.toDataURL('image/jpeg', 0.9), aspect: img.height / img.width };
        $('.sim-imp-name').textContent = file.name + ' (' + img.width + '×' + img.height + ' px)';
        form.w.value = 120; form.h.value = Math.round(120 * pending.aspect);
        form.hidden = false; form.w.focus();
      };
      img.onerror = () => api.message('เปิดรูปนี้ไม่ได้', 'error');
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  };
  form.w.oninput = () => { if (pending) form.h.value = Math.round(form.w.value * pending.aspect); };
  $('[data-a="impcancel"]').onclick = () => { form.hidden = true; pending = null; };
  form.onsubmit = (e) => { e.preventDefault(); if (pending) api.importField(pending.src, pending.name, +form.w.value, +form.h.value); form.hidden = true; pending = null; };
  api.importField = async (src, name, wcm, hcm) => {
    if (!(wcm > 0 && hcm > 0)) return;
    const o = { id: 'img_' + Date.now().toString(36), name: `${name} (${wcm}×${hcm} ซม.)`, src, w: wcm * 10, h: hcm * 10 };
    addImported(o);
    const list = [...loadSaved(), o].slice(-5);
    for (let n = list.length; n > 0; n--) { try { localStorage.setItem(SAVED, JSON.stringify(list.slice(-n))); break; } catch (e) { /* เต็ม: เก็บน้อยลง */ } }
    await useField(o.id);
    api.message('ใช้สนาม "' + o.name + '" แล้ว — สีดำในรูปคือเส้น', 'info');
    setTimeout(() => api.message(''), 4000);
  };
  $('[data-a="speed"]').onchange = (e) => { sim.S.speed = +e.target.value; };
  el.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => {
    camMode = b.dataset.cam;
    el.querySelectorAll('[data-cam]').forEach((x) => x.classList.toggle('on', x === b));
    const p = R.robot.position;
    if (camMode === 'top') { camera.position.set(0, Math.max(sim.S.field.w, sim.S.field.h * camera.aspect) / camera.aspect * 1.5, 1); controls.target.set(0, 0, 0); }
    if (camMode === 'orbit') camera.position.copy(p).add(new THREE.Vector3(260, 200, 260));
  }));
  el.querySelectorAll('[data-b]').forEach((b) => {
    const k = b.dataset.b;
    const up = () => { sim.press(k, false); b.classList.remove('down'); };
    b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); sim.press(k, true); b.classList.add('down'); };
    b.onpointerup = up; b.onpointercancel = up;
  });

  // ---- สถานะ
  const msg = $('.sim-msg');
  api.message = (text, kind = 'error') => { msg.hidden = !text; msg.className = 'sim-msg ' + kind; msg.textContent = text || ''; };
  const STATUS = { idle: 'พร้อม', running: 'กำลังรัน', stopped: 'หยุดแล้ว', done: 'จบโปรแกรม', error: 'ผิดพลาด' };
  sim.on('status', (S) => {
    $('[data-a="run"]').disabled = S.status === 'running';
    $('[data-a="stop"]').disabled = S.status !== 'running';
    const w = $('.sim-wait'); w.hidden = !S.waiting; if (S.waiting) w.innerHTML = `กดปุ่ม <b>${S.waiting}</b> บนหุ่น <small>(กด “วางหุ่นใหม่” ก่อนได้)</small>`;
    el.querySelectorAll('[data-b]').forEach((b) => b.classList.toggle('want', b.dataset.b === S.waiting));
    if (S.status === 'error') api.message(S.error, 'error');
  });

  const sensEl = $('[data-h="sens"]');
  sensEl.innerHTML = Array.from({ length: 8 }, (_, i) => `<div><i></i><span>A${i}</span></div>`).join('');
  const bars = [...sensEl.querySelectorAll('i')];
  const H = (k) => $(`[data-h="${k}"]`);

  function snapCam() {
    const S = sim.S, f = new THREE.Vector3(Math.sin(S.th), 0, Math.cos(S.th));
    camera.position.set(S.x, 0, S.z).addScaledVector(f, -340).add(new THREE.Vector3(0, 230, 0));
    controls.target.set(S.x, 30, S.z);
  }

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas.parentElement);

  let lastT = performance.now(), n = 0, lastSensors = null;
  const cubeMeshes = [];
  function frame() {
    requestAnimationFrame(frame);
    if (!api.visible) return;
    const t = performance.now(), dt = Math.min((t - lastT) / 1000, 0.05); lastT = t;
    sim.idle(dt * 1000 * sim.S.speed);
    const S = sim.S;
    R.robot.position.set(S.x, 0, S.z); R.robot.rotation.y = S.th;
    for (const w of R.wheels.L) w.rotation.x += S.vl / 21.5 * dt * S.speed;
    for (const w of R.wheels.R) w.rotation.x += S.vr / 21.5 * dt * S.speed;
    if (lastSensors !== S.sensors) {
      lastSensors = S.sensors;
      S.sensors.forEach((p, i) => { dots[i].visible = !!p; if (p) dots[i].position.set(p.x, 0.6, p.z); });
      R.barGroup.visible = S.robot === 'bar'; R.missionGroup.visible = S.robot === 'mission';
      robotSel.value = S.robot;
    }
    for (let i = 0; i < 8; i++) {
      const on = S.raw[i] > 2000;
      dots[i].material.color.setHex(on ? 0xff3b1f : 0x2a2a2a);
      if (R.SENS[i]) R.SENS[i].led.material.emissive.setHex(on ? 0xff2200 : 0);
    }
    for (const m of R.MSENS) m.led.material.emissive.setHex(S.raw[m.ch] > 2000 ? 0xff2200 : 0);
    // ปล่อง: จำนวนลูกบาศก์ที่เหลือ และแขนดีดตามมุมเซอร์โว
    for (const [side, ch] of [['front', 1], ['back', 2]]) {
      const T = R.towers[side], n = S.cubes[side];
      const gone = T.cubes.length - n;   // ลูกล่างออกไปก่อน ลูกที่เหลือตกลงมาแทน
      T.cubes.forEach((c, k) => { c.visible = k >= gone; c.position.y = 4 + 10 + (k - gone) * 20; });
      const rest = S.servoRest[ch], a = S.servo[ch];
      const swing = rest === undefined || a === null ? 0 : Math.min(Math.abs(a - rest), 90) * Math.PI / 180;
      T.pivot.rotation.y = T.dir * swing;
    }
    // ลูกบาศก์ที่ดีดออกแล้ว: เลื่อนออกจากปล่องไปวางบนพื้นใน 0.25 วินาที
    while (cubeMeshes.length > S.dropped.length) scene.remove(cubeMeshes.pop());
    S.dropped.forEach((d, i) => {
      let m = cubeMeshes[i];
      if (!m) { m = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshStandardMaterial({ color: d.color, roughness: .45 })); m.castShadow = m.receiveShadow = true; scene.add(m); cubeMeshes.push(m); }
      const k = Math.min(1, Math.max(0, (S.t - d.t) / 250));
      const sx = d.x - Math.sin(d.th) * (d.side === 'front' ? 52 : -52), sz = d.z - Math.cos(d.th) * (d.side === 'front' ? 52 : -52);
      m.position.set(sx + (d.x - sx) * k, 10 + 25 * (1 - k) * (1 - k), sz + (d.z - sz) * k);
      m.rotation.y = d.th;
    });
    // รอยทาง
    if (trailRef !== S.trail || trailN !== S.trail.length) {
      trailRef = S.trail; trailN = Math.min(S.trail.length, MAXP);
      for (let i = 0; i < trailN; i++) { trailPos[i * 3] = S.trail[i][0]; trailPos[i * 3 + 1] = 1; trailPos[i * 3 + 2] = S.trail[i][1]; }
      trailGeo.setDrawRange(0, trailN); trailGeo.attributes.position.needsUpdate = true;
    }
    // HUD
    if (++n % 4 === 0) {
      H('status').textContent = S.waiting ? 'รอปุ่ม ' + S.waiting : STATUS[S.status] || S.status;
      H('time').textContent = (S.t / 1000).toFixed(1) + ' s';
      let yaw = ((S.th - S.yawZero) * 180 / Math.PI) % 360; if (yaw > 180) yaw -= 360; if (yaw < -180) yaw += 360;
      H('yaw').textContent = yaw.toFixed(1) + '°';
      const side = (a, b) => Math.round(S.cmd[a] && S.cmd[b] ? (S.cmd[a] + S.cmd[b]) / 2 : S.cmd[a] || S.cmd[b]);
      H('mot').textContent = `${side(0, 2)} / ${side(1, 3)} %`;
      H('enc').textContent = `${Math.round(S.enc[0] - S.encOff[0])} / ${Math.round(S.enc[1] - S.encOff[1])}`;
      bars.forEach((b, i) => { b.style.height = Math.round(S.raw[i] / 4095 * 100) + '%'; b.parentElement.title = 'A' + i + ' = ' + S.raw[i]; });
      const sv = S.servo.map((v, i) => (v === null ? null : `S${i} ${Math.round(v)}°`)).filter(Boolean);
      H('cubes').textContent = S.robot === 'mission' ? `${S.cubes.front} / ${S.cubes.back}` : '—';
      H('servo').textContent = sv.length ? sv.join('  ') : '—';
      drawOled(S, yaw);
    }
    // กล้อง
    const p = R.robot.position, fwd = new THREE.Vector3(Math.sin(S.th), 0, Math.cos(S.th)), k = Math.min(1, dt * 3);
    if (camMode === 'chase') {
      camera.position.lerp(p.clone().addScaledVector(fwd, -340).add(new THREE.Vector3(0, 230, 0)).add(new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(110)), k);
      controls.target.lerp(p.clone().addScaledVector(fwd, 60).setY(30), Math.min(1, dt * 5));
    } else if (camMode === 'close') {
      camera.position.lerp(p.clone().addScaledVector(fwd, -130).add(new THREE.Vector3(0, 180, 0)), k);
      controls.target.lerp(p.clone().setY(40), Math.min(1, dt * 5));
    } else if (camMode === 'orbit') controls.target.lerp(p.clone().setY(35), Math.min(1, dt * 4));
    sun.position.copy(p).add(new THREE.Vector3(300, 700, 250)); sun.target.position.copy(p);
    controls.update();
    renderer.render(scene, camera);
  }
  function drawOled(S, yaw) {
    const g = R.oledCtx; g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#9ad8ff'; g.font = 'bold 26px Consolas, monospace'; g.fillText('RAPTOR X4', 52, 36);
    g.font = '20px Consolas, monospace'; g.fillStyle = '#fff';
    g.fillText('YAW ' + yaw.toFixed(1).padStart(7) + '\u00b0', 22, 84);
    g.fillText('T   ' + (S.t / 1000).toFixed(1).padStart(7) + ' s', 22, 116);
    g.fillText('VBAT  7.62 V', 22, 148);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(128, 206, 34, 0, Math.PI * 2); g.stroke();
    const a = -yaw * Math.PI / 180 - Math.PI / 2; g.beginPath(); g.moveTo(128, 206); g.lineTo(128 + 30 * Math.cos(a), 206 + 30 * Math.sin(a)); g.stroke();
    R.oledTex.needsUpdate = true;
  }
  snapCam(); resize(); frame();
  try { const last = localStorage.getItem('altide.simField'); if (last && last !== sim.S.field.id && Fields.byId[last]) useField(last); } catch (e) {}
  api.show = (v) => { api.visible = v; if (v) { resize(); lastT = performance.now(); } };
  api.snapCam = snapCam;
  api.setCam = (m) => el.querySelector(`[data-cam="${m}"]`).click();
  api.peek = (x, y, z) => { camMode = "orbit"; const R = sim.S; camera.position.set(R.x + x, y, R.z + z); controls.target.set(R.x, 15, R.z); controls.update(); };
  return api;
}

window.SimView = { mount };
window.dispatchEvent(new Event('simview-ready'));
