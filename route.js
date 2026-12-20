// วางเส้นทางสนามช่อง 1–8 (120 ซม.): ผู้ใช้ใส่ลำดับช่อง เช่น 1-3-4-5-7-6-8-2
// แล้วสร้างคำสั่ง FTurn / BTurn / FFd / BBd แบบเดียวกับไฟล์ xRUN.ino ของตัวอย่าง 11
//
// สนามแบ่งเป็นตาราง 4 x 4 ช่อง (ช่องละ 30 ซม.)  แถว 0 = บน (ช่อง 8 7 6 5)  แถว 3 = ล่าง (ช่อง 1 2 3 4)
// หุ่นไม่หมุนกลับหลัง: หันหน้าทางไหนก็ใช้ เดินหน้า (F...) หรือ ถอยหลัง (B...) ตามทิศที่ต้องไป
// เลี้ยว 'l' / 'r' = หัวหุ่นหมุนซ้าย / ขวา (ทั้งตอนเดินหน้าและถอยหลัง) เหมือน SET3 / SET4 ในตัวอย่าง
(() => {
  const BOX = { 1: [3, 0], 2: [3, 1], 3: [3, 2], 4: [3, 3], 8: [0, 0], 7: [0, 1], 6: [0, 2], 5: [0, 3] }; // [แถว, คอลัมน์]
  // กำแพงในสนาม (ตามลายสนาม zone8_120.jpg)
  // ตั้ง: ระหว่างคอลัมน์ c กับ c+1 ในแถว r      นอน: ระหว่างแถว r กับ r+1 ในคอลัมน์ c
  const VWALL = new Set(['0:0', '3:0', '0:1', '2:1', '3:1', '0:2', '3:2']);
  const HWALL = new Set(['1:0', '1:2']);
  const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];   // 0 เหนือ (ขึ้น) 1 ตะวันออก 2 ใต้ 3 ตะวันตก
  const NAME = ['ขึ้น', 'ขวา', 'ลง', 'ซ้าย'];

  function open(r, c, d) {
    const [dr, dc] = DIRS[d], r2 = r + dr, c2 = c + dc;
    if (r2 < 0 || r2 > 3 || c2 < 0 || c2 > 3) return false;
    if (dc) return !VWALL.has(`${r}:${Math.min(c, c2)}`);
    return !HWALL.has(`${Math.min(r, r2)}:${c}`);
  }

  // ทางสั้นสุด (ก้าวละ 10 เลี้ยวละ 3: ระยะเท่ากันให้เลี้ยวน้อยกว่า)  คืนรายการทิศของแต่ละก้าว
  function path(a, b) {
    const [r0, c0] = BOX[a], [r1, c1] = BOX[b];
    const key = (r, c, d) => `${r},${c},${d}`, dist = new Map(), prev = new Map(), q = [];
    for (let d = 0; d < 4; d++) if (open(r0, c0, d)) { const [dr, dc] = DIRS[d], k = key(r0 + dr, c0 + dc, d); dist.set(k, 10); prev.set(k, null); q.push([10, r0 + dr, c0 + dc, d]); }
    while (q.length) {
      q.sort((x, y) => x[0] - y[0]);
      const [cost, r, c, d] = q.shift(), k = key(r, c, d);
      if (cost > dist.get(k)) continue;
      if (r === r1 && c === c1) { const steps = []; let s = k; while (s) { steps.unshift(+s.split(',')[2]); s = prev.get(s); } return steps; }
      for (const t of [0, 1, 3]) {          // ตรงไป เลี้ยวขวา เลี้ยวซ้าย (ไม่กลับหลัง)
        const d2 = (d + t) % 4; if (!open(r, c, d2)) continue;
        const [dr, dc] = DIRS[d2], k2 = key(r + dr, c + dc, d2), nc = cost + 10 + (t ? 3 : 0);
        if (!dist.has(k2) || nc < dist.get(k2)) { dist.set(k2, nc); prev.set(k2, k); q.push([nc, r + dr, c + dc, d2]); }
      }
    }
    return null;
  }

  const END_ENC = [0, 500, 2000, 4000];
  // ค่าที่จูนแล้วจาก SET3 / SET4 ในไฟล์ xRUN.ino ของตัวอย่าง 11 (ช่วงที่ตรงกันจะได้ค่าเหล่านี้แทน 0)
  const TUNED = {
    '3-1F': [[-200, 100, 350, -200, 200, 0], 450], '1-6B': [[-350, 350, 200, 200], 300], '6-7F': [[200, 200], 300], '7-8B': [[0, 0], 300],
    '3-8F': [[-200, 200, 350, -200], 600], '8-1B': [[-550, 600, 200, 380], 800], '1-7F': [[-150, 320], 2000], '7-2B': [[], 2400],
    '2-6F': [[-625, 240], 800], '6-4B': [[-300, 250], 2000], '4-5F': [[], 4700],
  };    // ระยะ encoder ก่อนวิ่งหาเส้นช่วงสุดท้าย (1 / 2 / 3 ช่อง) — จูนในสนามจริง

  function parse(text) {
    const seq = String(text || '').split(/[^0-9]+/).filter(Boolean).map(Number);
    if (seq.length < 2) throw new Error('ใส่ลำดับช่องอย่างน้อย 2 ช่อง เช่น 1-3-4-5');
    for (const n of seq) if (!BOX[n]) throw new Error(`ไม่มีช่อง ${n} (สนามนี้มีช่อง 1–8)`);
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) throw new Error(`ช่อง ${seq[i]} ซ้ำติดกัน`);
    return seq;
  }

  // แปลงลำดับช่องเป็นคำสั่ง  คืน [{from, to, cmds:[{fn, args}]}]
  function plan(text) {
    const seq = parse(text);
    let head = BOX[seq[0]][0] === 3 ? 0 : 2;        // เริ่มที่ช่องล่างหันขึ้น เริ่มที่ช่องบนหันลง
    const legs = [];
    for (let i = 1; i < seq.length; i++) {
      const steps = path(seq[i - 1], seq[i]);
      if (!steps) throw new Error(`หาทางจากช่อง ${seq[i - 1]} ไป ${seq[i]} ไม่ได้`);
      const fwd = steps[0] === head;                 // ทิศแรกตรงกับหัวหุ่น = เดินหน้า, ตรงข้าม = ถอยหลัง
      if (!fwd && steps[0] !== (head + 2) % 4) throw new Error(`ช่อง ${seq[i - 1]}: หุ่นต้องหมุนก่อนออก (ยังไม่รองรับ)`);
      const runs = []; for (const d of steps) { if (runs.length && runs[runs.length - 1].d === d) runs[runs.length - 1].n++; else runs.push({ d, n: 1 }); }
      const cmds = [];
      runs.forEach((run, k) => {
        if (k < runs.length - 1) {
          const turn = ((runs[k + 1].d - run.d + 4) % 4) === 1 ? 'r' : 'l';
          cmds.push({ fn: fwd ? 'FTurn' : 'BTurn', args: [run.n, turn, 0], note: `${NAME[run.d]} ${run.n} ช่อง` });
        } else cmds.push({ fn: fwd ? 'FFd' : 'BBd', args: [END_ENC[Math.min(run.n, 3)], 0], note: `${NAME[run.d]} ${run.n} ช่อง เข้าช่อง ${seq[i]}` });
      });
      const tu = TUNED[`${seq[i - 1]}-${seq[i]}${fwd ? 'F' : 'B'}`];
      if (tu && tu[0].length === cmds.length - 1) { tu[0].forEach((p, k) => { cmds[k].args[2] = p; }); cmds[cmds.length - 1].args[0] = tu[1]; }
      const last = steps[steps.length - 1];
      head = fwd ? last : (last + 2) % 4;
      legs.push({ from: seq[i - 1], to: seq[i], fwd, cmds });
    }
    return { seq, legs };
  }

  const arg = (v) => (typeof v === 'string' ? `'${v}'` : String(v));
  function toC(text) {
    const p = plan(text);
    let s = `  // เส้นทาง ${p.seq.join('-')} (สร้างจากตัววางเส้นทาง: จูนค่าระยะในสนามจริง)\n`;
    for (const L of p.legs) {
      s += `\n  //////////  ${L.from}-${L.to}  //////////\n`;
      for (const c of L.cmds) s += `  ${c.fn}(${c.args.map(arg).join(', ')});\n`;
    }
    return s;
  }
  // บล็อก (สำหรับใส่ใน "ชุดคำสั่ง SET")
  function toBlocks(text) {
    const p = plan(text), n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } }), out = [];
    for (const L of p.legs) {
      out.push({ type: 'rx_code', extraState: { lines: [`//////////  ${L.from}-${L.to}  //////////`] }, fields: { T0: `//////////  ${L.from}-${L.to}  //////////` } });
      for (const c of L.cmds) {
      if (c.fn === 'FTurn' || c.fn === 'BTurn') out.push({ type: 'rx4_box_turn', fields: { M: c.fn, N: String(c.args[0]), A: c.args[1] }, inputs: { PLUS: n(c.args[2]) } });
      else out.push({ type: 'rx4_ffd', fields: { D: c.fn, DROP: '0' }, inputs: { ENC: n(c.args[0]), PLUS: n(c.args[1]) } });
      }
    }
    return out;
  }
  window.RX4Route = { BOX, plan, toC, toBlocks, path };
})();
