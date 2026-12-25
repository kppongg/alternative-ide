/* แดชบอร์ดค่าสด: อ่านบรรทัด @ชื่อ=ค่า จาก Serial แล้วแสดงเป็นการ์ด */
'use strict';
window.Dash = (function () {
  const vals = new Map();   // key -> {v, hist[], el}
  let root, grid, lastSeen = 0, raf = 0;
  const LABEL = { A0: 'เซนเซอร์ A0', A1: 'เซนเซอร์ A1', A2: 'เซนเซอร์ A2', A3: 'เซนเซอร์ A3', A4: 'เซนเซอร์ A4', A5: 'เซนเซอร์ A5', A6: 'เซนเซอร์ A6', A7: 'เซนเซอร์ A7',
    E1: 'เอนโค้ดเดอร์ 1', E2: 'เอนโค้ดเดอร์ 2', E3: 'เอนโค้ดเดอร์ 3', E4: 'เอนโค้ดเดอร์ 4', SW_A: 'ปุ่ม A', SW_B: 'ปุ่ม B', SW_OK: 'ปุ่ม OK', KNOB: 'ปุ่มหมุน', BATT: 'แบต (V)', YAW: 'มุมหัน (°)' };
  const RANGE = (k) => (/^A\d+$|KNOB/.test(k) ? [0, 4095] : /^SW_/.test(k) ? [0, 1] : k === 'BATT' ? [0, 13] : k === 'YAW' ? [-180, 180] : null);

  function mount(el, send) {
    root = el;
    root.innerHTML = `
      <div class="dash-tools">
        <span class="dash-state" id="dash-state">ยังไม่มีค่าเข้ามา</span>
        <button class="btn small" id="dash-upload" title="อัปโหลดโปรแกรมที่ส่งค่าทุกเซนเซอร์มาแสดง">อัปโหลดโปรแกรมทดสอบบอร์ด</button>
      </div>
      <div class="dash-grid" id="dash-grid"><div class="dash-empty">
        เชื่อมต่อบอร์ดแล้วค่าจะขึ้นที่นี่ทันที<br><br>
        • กด <b>อัปโหลดโปรแกรมทดสอบบอร์ด</b> เพื่อดูค่าทุกเซนเซอร์ เอนโค้ดเดอร์ ปุ่ม แบต ไจโร<br>
        • หรือใช้บล็อก <b>ส่งค่าแดชบอร์ด</b> ในโปรแกรมของตัวเอง (โค้ด C: <code>Serial.println("@ชื่อ=" + String(ค่า))</code>)
      </div></div>
      <div class="dash-ctl">
        <div class="dash-ctl-title">ทดสอบมอเตอร์ / เซอร์โว <span>(ใช้กับโปรแกรมทดสอบบอร์ด)</span></div>
        ${[1, 2, 3, 4].map((m) => `<label class="sl"><span>M${m}</span><input type="range" min="-100" max="100" value="0" data-m="${m}"><b>0</b></label>`).join('')}
        <label class="sl"><span><select id="dash-sch">${[0, 1, 2, 3, 4, 5, 6].map((s) => `<option>S${s}</option>`).join('')}</select></span><input type="range" min="0" max="180" value="90" id="dash-servo"><b>90°</b></label>
        <div class="dash-btns"><button class="btn small" data-c="STOP">หยุดมอเตอร์</button><button class="btn small" data-c="BEEP">บี๊บ</button><button class="btn small" data-c="Z">ล้างมุม</button></div>
      </div>`;
    grid = root.querySelector('#dash-grid');
    root.querySelectorAll('input[data-m]').forEach((r) => {
      r.oninput = () => { r.nextElementSibling.textContent = r.value; send(`M${r.dataset.m} ${r.value}`); };
      r.ondblclick = () => { r.value = 0; r.oninput(); };
    });
    const sv = root.querySelector('#dash-servo');
    sv.oninput = () => { sv.nextElementSibling.textContent = sv.value + '°'; send(`S${root.querySelector('#dash-sch').value.slice(1)} ${sv.value}`); };
    root.querySelectorAll('[data-c]').forEach((b) => {
      b.onclick = () => { if (b.dataset.c === 'STOP') root.querySelectorAll('input[data-m]').forEach((r) => { r.value = 0; r.nextElementSibling.textContent = '0'; }); send(b.dataset.c); };
    });
    setInterval(() => {
      const st = root.querySelector('#dash-state');
      const age = Date.now() - lastSeen;
      st.textContent = !lastSeen ? 'ยังไม่มีค่าเข้ามา' : age < 1500 ? `รับค่าสด · ${vals.size} ค่า` : 'ค่าหยุดอัปเดต';
      st.className = 'dash-state' + (lastSeen && age < 1500 ? ' on' : '');
    }, 500);
    return root.querySelector('#dash-upload');
  }

  function feed(line) {
    const m = line.match(/^@([^=\s]{1,32})=\s*(-?[\d.]+|[^\r\n]*)\s*$/);
    if (!m) return false;
    const k = m[1], v = m[2];
    lastSeen = Date.now();
    let e = vals.get(k);
    if (!e) {
      if (grid.querySelector('.dash-empty')) grid.innerHTML = '';
      e = { hist: [], el: document.createElement('div') };
      e.el.className = 'tile';
      e.el.innerHTML = `<div class="tile-k">${esc(LABEL[k] || k)}</div><div class="tile-v"></div><canvas width="140" height="26"></canvas>`;
      grid.appendChild(e.el);
      vals.set(k, e);
      sortTiles();
    }
    e.v = v;
    const n = parseFloat(v);
    if (!isNaN(n)) { e.hist.push(n); if (e.hist.length > 60) e.hist.shift(); }
    if (!raf) raf = requestAnimationFrame(draw);
    return true;
  }
  function sortTiles() {
    const order = (k) => (LABEL[k] ? Object.keys(LABEL).indexOf(k) : 100) + k;
    [...vals.entries()].sort((a, b) => String(order(a[0])).localeCompare(String(order(b[0])), undefined, { numeric: true })).forEach(([, e]) => grid.appendChild(e.el));
  }
  function draw() {
    raf = 0;
    for (const [k, e] of vals) {
      const vEl = e.el.querySelector('.tile-v');
      const isSw = /^SW_/.test(k);
      vEl.textContent = isSw ? (e.v === '1' ? 'กด' : '—') : e.v;
      e.el.classList.toggle('on', isSw && e.v === '1');
      const c = e.el.querySelector('canvas'), g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      const h = e.hist; if (h.length < 2 || isSw) continue;
      let [lo, hi] = RANGE(k) || [Math.min(...h), Math.max(...h)];
      if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
      g.strokeStyle = '#F5A623'; g.lineWidth = 1.5; g.beginPath();
      h.forEach((y, i) => { const X = i / 59 * (c.width - 2) + 1, Y = c.height - 2 - (y - lo) / (hi - lo) * (c.height - 4); i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
    }
  }
  function clear() { vals.clear(); lastSeen = 0; if (grid) grid.innerHTML = '<div class="dash-empty">รอค่าจากบอร์ด…</div>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  return { mount, feed, clear };
})();
