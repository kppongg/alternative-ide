// สนามจำลอง — ใช้ร่วมกันระหว่างตัวจำลอง (runtime.js) และภาพ 3 มิติ (view.js). หน่วย mm
// พิกัด: x, z บนพื้น; หัวหุ่น th (rad), ทิศหน้า = (sin th, cos th); th เพิ่ม = เลี้ยวซ้าย
(function (root) {
  const LINE = 19;

  // ---- สนามเส้นวงรี (สี่เหลี่ยมมุมมน)
  const L = 1400, R = 380;
  const per = 2 * L + 2 * Math.PI * R;
  function pathAt(s) {
    s = ((s % per) + per) % per;
    const segs = [L, Math.PI * R, L, Math.PI * R];
    let i = 0; while (s > segs[i]) { s -= segs[i]; i++; }
    if (i === 0) return { x: -L / 2 + s, z: R };
    if (i === 1) { const a = s / R; return { x: L / 2 + R * Math.sin(a), z: R * Math.cos(a) }; }
    if (i === 2) return { x: L / 2 - s, z: -R };
    const a = s / R; return { x: -L / 2 - R * Math.sin(a), z: -R * Math.cos(a) };
  }
  const track = {
    id: 'track', name: 'สนามเส้นวงรี', w: 4000, h: 2400,
    start: { x: -L / 2 - 60, z: R, th: Math.PI / 2 },
    dist(x, z) {
      const ax = Math.abs(x);
      if (ax <= L / 2) return Math.abs(Math.abs(z) - R);
      return Math.abs(Math.hypot(ax - L / 2, z) - R);
    },
    draw(g, px) {
      g.strokeStyle = '#111'; g.lineWidth = LINE / px; g.lineJoin = 'round'; g.beginPath();
      for (let s = 0; s <= per; s += 5) { const p = pathAt(s); const X = (p.x + this.w / 2) / px, Y = (p.z + this.h / 2) / px; s ? g.lineTo(X, Y) : g.moveTo(X, Y); }
      g.closePath(); g.stroke();
      g.fillStyle = '#c8102e'; const st = pathAt(0); g.fillRect((st.x + this.w / 2) / px - 2, (st.z + this.h / 2) / px - 40 / px, 4, 80 / px);
    },
  };

  // ---- สนามภารกิจ: ตารางเส้นดำทุก 300 mm (6 x 6 ช่อง)
  const CELL = 300, N = 6;
  const grid = {
    id: 'grid', name: 'สนามตาราง 30 ซม.', w: CELL * N + 600, h: CELL * N + 600,
    start: { x: -CELL * N / 2 + CELL / 2, z: -CELL * N / 2 + CELL / 2, th: 0 },
    dist(x, z) {
      const lim = CELL * N / 2;
      let d = 1e9;
      if (Math.abs(z) <= lim + LINE / 2) { const k = Math.round(x / CELL); if (Math.abs(k) <= N / 2) d = Math.min(d, Math.abs(x - k * CELL)); }
      if (Math.abs(x) <= lim + LINE / 2) { const k = Math.round(z / CELL); if (Math.abs(k) <= N / 2) d = Math.min(d, Math.abs(z - k * CELL)); }
      return d;
    },
    draw(g, px) {
      const lim = CELL * N / 2, o = (v, s) => (v + s / 2) / px;
      g.strokeStyle = '#111'; g.lineWidth = LINE / px; g.lineCap = 'square';
      for (let k = -N / 2; k <= N / 2; k++) {
        g.beginPath(); g.moveTo(o(k * CELL, this.w), o(-lim, this.h)); g.lineTo(o(k * CELL, this.w), o(lim, this.h)); g.stroke();
        g.beginPath(); g.moveTo(o(-lim, this.w), o(k * CELL, this.h)); g.lineTo(o(lim, this.w), o(k * CELL, this.h)); g.stroke();
      }
      g.fillStyle = 'rgba(245,166,35,.35)';
      g.fillRect(o(-lim + 12, this.w), o(-lim + 12, this.h), (CELL - 24) / px, (CELL - 24) / px);
    },
  };

  // ---- พื้นโล่ง
  const open = {
    id: 'open', name: 'พื้นโล่ง', w: 3000, h: 3000,
    start: { x: 0, z: 0, th: 0 },
    dist() { return 1e9; },
    draw(g, px) {
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2 / px;
      g.beginPath(); g.arc(this.w / 2 / px, this.h / 2 / px, 60 / px, 0, Math.PI * 2); g.stroke();
    },
  };

  // ---- สนามจากรูปภาพ: เซนเซอร์อ่านความมืดของรูป (ดำ = เส้น), พิกัดรูป x -> x, y -> z
  const MM_PER_PX = 2;
  function imageField({ id, name, src, w, h, start }) {
    const f = {
      id, name, src, w, h, image: null, lum: null, gw: 0, gh: 0,
      start: start || { x: 0, z: h / 2 - 160, th: Math.PI },
      dist() { return 1e9; },
      draw() {},
      // ความมืด 0..1 เฉลี่ยในวง ~6 mm
      sample(x, z) {
        if (!f.lum) return 0;
        const gx = (x + f.w / 2) / MM_PER_PX, gz = (z + f.h / 2) / MM_PER_PX;
        if (gx < 0 || gz < 0 || gx >= f.gw || gz >= f.gh) return 0.55;   // นอกสนาม = โต๊ะไม้
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const ix = Math.min(f.gw - 1, Math.max(0, Math.round(gx) + dx)), iy = Math.min(f.gh - 1, Math.max(0, Math.round(gz) + dy));
          sum += f.lum[iy * f.gw + ix]; n++;
        }
        return 1 - sum / n / 255;
      },
      load() {
        if (f.lum) return Promise.resolve(f);
        return new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => {
            f.image = img;
            f.gw = Math.max(1, Math.round(f.w / MM_PER_PX)); f.gh = Math.max(1, Math.round(f.h / MM_PER_PX));
            const c = document.createElement('canvas'); c.width = f.gw; c.height = f.gh;
            const g = c.getContext('2d'); g.drawImage(img, 0, 0, f.gw, f.gh);
            const d = g.getImageData(0, 0, f.gw, f.gh).data, lum = new Uint8Array(f.gw * f.gh);
            for (let i = 0; i < lum.length; i++) lum[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
            f.lum = lum; res(f);
          };
          img.onerror = () => rej(new Error('เปิดรูปสนามไม่ได้'));
          img.src = src;
        });
      },
    };
    return f;
  }
  // สนามช่อง 1–8 ขนาด 120 x 120 ซม. เริ่มที่ช่อง 1 หันเข้าสนาม
  const zone8 = imageField({ id: 'zone8', name: 'สนามช่อง 1–8 (120 ซม.)', src: 'sim/fields/zone8_120.jpg', w: 1200, h: 1200, start: { x: -450, z: 470, th: Math.PI } });
  // ช่องเริ่ม 1-4 ด้านล่าง (หันเข้าสนาม) 5-8 ด้านบน (5 อยู่ขวาสุด) วัดจากรูปสนาม 2000 px = 1200 mm
  zone8.starts = {};
  [-446, -155, 145, 443].forEach((x, i) => {
    zone8.starts[i + 1] = { x, z: 470, th: Math.PI };
    zone8.starts[8 - i] = { x, z: -470, th: 0 };
  });

  const byId = { track, grid, open, zone8 };
  const list = [track, grid, open, zone8];
  function add(field) { if (byId[field.id]) list.splice(list.indexOf(byId[field.id]), 1); byId[field.id] = field; list.push(field); return field; }
  root.RX4Fields = { LINE, list, byId, add, imageField };
})(typeof window !== 'undefined' ? window : globalThis);
