// Alternative IDE ฉบับเว็บ: แทน window.ide (ที่โปรแกรมบนเครื่องได้จาก Electron) ด้วยของในเบราว์เซอร์
// - บันทึกโปรแกรมไว้ในเบราว์เซอร์ (localStorage) และดาวน์โหลดลงเครื่องเป็น .zip
// - เปิดไฟล์ .ino/.h/.cpp หรือ .zip จากเครื่อง
// - ตรวจโค้ด/อัปโหลดลงบอร์ด ทำได้เฉพาะโปรแกรมบนเครื่อง (ต้องใช้ arduino-cli)
(() => {
  const KEY = 'altide.web.sk.', RECENT = 'altide.web.recent';
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  };
  const recent = () => { try { return JSON.parse(ls.get(RECENT) || '[]').filter((d) => ls.get(KEY + d.slice(4))); } catch (e) { return []; } };
  const addRecent = (dir) => { const r = [dir, ...recent().filter((d) => d !== dir)].slice(0, 8); ls.set(RECENT, JSON.stringify(r)); return r; };
  const clean = (s) => String(s || '').trim().replace(/\.ino$/i, '').replace(/[^\w\-]/g, '_') || 'sketch';

  // ---------------------------------------------------------------- dialogs (alert/confirm ใช้ไม่ได้ในบางหน้าเว็บ)
  const css = document.createElement('style');
  css.textContent = `.wdlg{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:99999;font-family:inherit}
  .wdlg>div{background:#1e2227;color:#e6e6e6;border:1px solid #3a3f47;border-radius:12px;padding:20px 22px;min-width:320px;max-width:520px;box-shadow:0 20px 60px #000a}
  .wdlg h3{margin:0 0 8px;font-size:18px}.wdlg p{margin:0 0 14px;color:#aab;line-height:1.5}
  .wdlg input{width:100%;font:inherit;font-size:16px;padding:8px 10px;border-radius:8px;border:1px solid #3a3f47;background:#14171b;color:#fff;margin-bottom:14px}
  .wdlg .b{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
  .wdlg button{font:inherit;padding:8px 16px;border-radius:8px;border:1px solid #3a3f47;background:#2a2f36;color:#eee;cursor:pointer;min-height:40px}
  .wdlg button.p{background:#F5A623;color:#111;border-color:#F5A623;font-weight:700}`;
  document.head.appendChild(css);
  function dialog({ message, detail, buttons, input }) {
    return new Promise((res) => {
      const d = document.createElement('div'); d.className = 'wdlg';
      const box = document.createElement('div'); d.appendChild(box);
      const h = document.createElement('h3'); h.textContent = message; box.appendChild(h);
      if (detail) { const p = document.createElement('p'); p.textContent = detail; box.appendChild(p); }
      let inp = null;
      if (input != null) { inp = document.createElement('input'); inp.value = input; box.appendChild(inp); }
      const row = document.createElement('div'); row.className = 'b'; box.appendChild(row);
      const done = (i) => { d.remove(); res(inp ? (i === 0 ? inp.value : null) : i); };
      buttons.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; if (i === 0) b.className = 'p'; b.onclick = () => done(i); row.appendChild(b); });
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(buttons.length - 1); if (e.key === 'Enter' && inp) done(0); });
      document.body.appendChild(d);
      (inp || row.firstChild).focus(); if (inp) inp.select();
    });
  }

  // ---------------------------------------------------------------- zip (เก็บแบบไม่บีบอัด ชื่อไฟล์ UTF-8)
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(entries) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const e of entries) {
      const name = enc.encode(e.name), data = enc.encode(e.content), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = cen.reduce((s, u) => s + u.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  async function unzip(blob) {
    const u = new Uint8Array(await blob.arrayBuffer()), v = new DataView(u.buffer), dec = new TextDecoder(), out = [];
    let i = 0;
    while (i + 30 <= u.length && v.getUint32(i, true) === 0x04034b50) {
      const method = v.getUint16(i + 8, true), size = v.getUint32(i + 18, true), nl = v.getUint16(i + 26, true), xl = v.getUint16(i + 28, true);
      const name = dec.decode(u.subarray(i + 30, i + 30 + nl)), start = i + 30 + nl + xl;
      let data = u.subarray(start, start + size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (method !== 0) throw new Error('ไฟล์ zip นี้บีบอัดแบบที่เปิดไม่ได้');
      out.push({ name: name.split('/').pop(), content: dec.decode(data) });
      i = start + size;
    }
    return out.filter((f) => f.name);
  }

  // ---------------------------------------------------------------- download
  let dl;
  try { dl = window.claude && window.claude.use ? window.claude.use('downloads') : null; } catch (e) { dl = null; }
  async function download(filename, blob) {
    const ns = dl ? await Promise.race([dl, new Promise((r) => setTimeout(() => r(null), 1500))]) : null;
    if (ns) { await ns.save({ filename, data: blob }); return true; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }
  const entries = (sk) => [...sk.files, ...(sk.blocks ? [{ name: sk.name + '.blocks.json', content: sk.blocks }] : [])];

  // ---------------------------------------------------------------- open files from the computer
  function pickFiles() {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.ino,.h,.hpp,.cpp,.c,.json,.zip';
      i.onchange = () => res([...i.files]); i.oncancel = () => res([]);
      i.click();
    });
  }
  async function fromFiles(list) {
    let files = [];
    for (const f of list) {
      if (/\.zip$/i.test(f.name)) files.push(...(await unzip(f)));
      else files.push({ name: f.name, content: await f.text() });
    }
    const bj = files.find((f) => /\.blocks\.json$/i.test(f.name));
    files = files.filter((f) => /\.(ino|h|hpp|cpp|c)$/i.test(f.name));
    if (!files.length) throw new Error('ไม่พบไฟล์ .ino');
    let name = bj ? bj.name.replace(/\.blocks\.json$/i, '') : null;
    if (!name || !files.some((f) => f.name === name + '.ino')) name = files.find((f) => /\.ino$/i.test(f.name))?.name.replace(/\.ino$/i, '') || clean(files[0].name);
    const main = name + '.ino';
    files.sort((a, b) => (a.name === main ? -1 : b.name === main ? 1 : a.name.localeCompare(b.name)));
    return { dir: 'web:' + name, name, files, readOnly: false, blocks: bj ? bj.content : null };
  }

  const EX = window.WEB_EXAMPLES || [];
  const VERSION = window.WEB_VERSION || '';
  const desktopOnly = { web: true, code: 1, out: '', err: '' };
  const logs = [];

  window.ide = {
    web: true,
    info: async () => ({ version: VERSION + ' (เว็บ)', docs: 'เบราว์เซอร์', vendorOk: true, recent: recent() }),
    openExternal: async (u) => { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.click(); },
    reveal: async () => {},
    confirm: (o) => dialog(o),
    prompt: (o) => dialog({ ...o, buttons: o.buttons || ['ตกลง', 'ยกเลิก'], input: o.value || '' }),
    onCloseRequest: () => () => {},
    closeConfirmed: () => {},

    open: async (p) => {
      if (p && p.startsWith('web:')) { const s = ls.get(KEY + p.slice(4)); if (!s) throw new Error('ไม่พบโปรแกรมนี้ในเบราว์เซอร์แล้ว'); const o = JSON.parse(s); return { dir: p, name: o.name, files: o.files, readOnly: false, blocks: o.blocks || null }; }
      const list = await pickFiles();
      if (!list.length) return null;
      const sk = await fromFiles(list);
      ls.set(KEY + sk.name, JSON.stringify({ name: sk.name, files: sk.files, blocks: sk.blocks }));
      return sk;
    },
    save: async ({ name, files, blocks }) => {
      if (!ls.set(KEY + name, JSON.stringify({ name, files, blocks: blocks || null }))) throw new Error('บันทึกในเบราว์เซอร์ไม่ได้ (พื้นที่เต็มหรือถูกปิด) ใช้ ไฟล์ → ดาวน์โหลดลงเครื่อง');
      return true;
    },
    saveAs: async ({ name, files, blocks }) => {
      const n = await dialog({ message: 'บันทึกเป็น', detail: 'ตั้งชื่อโปรแกรม (ภาษาอังกฤษ ตัวเลข _ -) จะเก็บไว้ในเบราว์เซอร์นี้', buttons: ['บันทึก', 'ยกเลิก'], input: name });
      if (n == null) return null;
      const nn = clean(n);
      if (ls.get(KEY + nn) && nn !== name && (await dialog({ message: `มีโปรแกรม "${nn}" อยู่แล้ว เขียนทับไหม`, buttons: ['เขียนทับ', 'ยกเลิก'] })) !== 0) return null;
      const out = files.map((f, i) => ({ name: i === 0 && /\.ino$/i.test(f.name) ? nn + '.ino' : f.name, content: f.content }));
      ls.set(KEY + nn, JSON.stringify({ name: nn, files: out, blocks: blocks || null }));
      return { dir: 'web:' + nn, name: nn, files: out };
    },
    newName: async () => {
      const d = new Date(), stem = `sketch_${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      for (let i = 0; i < 26 * 26; i++) { const s = stem + String.fromCharCode(97 + Math.floor(i / 26) % 26) + (i >= 26 ? String.fromCharCode(97 + i % 26) : ''); if (!ls.get(KEY + s)) return { dir: 'web:' + s, name: s }; }
      return { dir: 'web:' + stem + Date.now(), name: stem + Date.now() };
    },
    addRecent: async (dir) => (dir && dir.startsWith('web:') ? addRecent(dir) : recent()),
    examples: async (set) => EX.filter((e) => (e.set || 'x4') === (set || 'x4')).map((e) => ({ name: e.name, dir: 'ex:' + e.name })),
    openExample: async (dir) => { const e = EX.find((x) => 'ex:' + x.name === dir); return { dir, name: e.name, files: e.files.map((f) => ({ ...f })), readOnly: true, blocks: e.blocks || null }; },
    download: async (sk) => (sk.files.length === 1 && !sk.blocks ? download(sk.files[0].name, new Blob([sk.files[0].content], { type: 'text/plain' })) : download(sk.name + '.zip', zip(entries(sk)))),

    compile: async () => desktopOnly,
    upload: async () => desktopOnly,
    cancel: async () => {},
    onLog: (cb) => { logs.push(cb); return () => {}; },

    ports: async () => [],
    onPorts: () => () => {},
    serialWant: async () => {},
  };
})();
