// แปลข้อความ error ของ gcc / arduino-cli เป็นภาษาไทย
// ใช้ได้ทั้งในเบราว์เซอร์ (window.ThaiErrors) และ node (module.exports)
(function (root) {
  const q = (s) => `<code>${esc(s)}</code>`;
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // [regex on the gcc message, title(m), explain(m)]
  const RULES = [
    [/expected ';' before (.+)/, () => 'ลืมใส่ ; (เซมิโคลอน)',
      (m) => `ทุกคำสั่งต้องจบด้วย ${q(';')} ให้เติม ${q(';')} ท้ายบรรทัดนี้ ${m[1] ? '(ก่อนถึง ' + q(strip(m[1])) + ')' : ''}`],
    [/expected ';' (at end of|after) (.+)/, () => 'ลืมใส่ ; (เซมิโคลอน)',
      () => `ต้องมี ${q(';')} ปิดท้ายตรงนี้ เช่นหลัง ${q('}')} ของ struct/class หรือท้ายการประกาศตัวแปร`],
    [/expected '\}' at end of input/, () => 'ปีกกาปิด } ไม่ครบ',
      () => `มี ${q('{')} มากกว่า ${q('}')} ให้นับปีกกาของแต่ละฟังก์ชัน / if / for / while แล้วเติม ${q('}')} ที่ขาด`],
    [/expected declaration before '\}' token/, () => 'ปีกกาปิด } เกินมา',
      () => `มี ${q('}')} เกิน 1 ตัว ลองลบ ${q('}')} ตัวที่ไม่มีคู่`],
    [/expected '\)' before (.+)/, () => 'วงเล็บปิด ) ไม่ครบ',
      () => `ทุก ${q('(')} ต้องมี ${q(')')} คู่กัน ให้ตรวจวงเล็บในบรรทัดนี้`],
    [/expected '\]' before/, () => 'วงเล็บเหลี่ยม ] ไม่ครบ', () => `ทุก ${q('[')} ต้องมี ${q(']')} คู่กัน`],
    [/expected '\(' before/, () => 'ลืมใส่วงเล็บ (', () => `คำสั่งนี้ต้องมีวงเล็บ เช่น ${q('if (x > 0)')} หรือ ${q('delay(100)')}`],
    [/expected '\{' before/, () => 'ลืมใส่ปีกกาเปิด {', () => `ฟังก์ชันหรือคำสั่งนี้ต้องมี ${q('{')} เปิดบล็อก`],
    [/expected primary-expression before '(.+)' token/, (m) => `เขียนไม่ครบก่อนเครื่องหมาย ${m[1]}`,
      (m) => `ก่อน ${q(m[1])} ต้องมีค่าหรือตัวแปร อาจพิมพ์เครื่องหมายเกิน ใส่วงเล็บผิด หรือเขียนชนิดข้อมูล (เช่น ${q('int')}) ตอนเรียกฟังก์ชัน`],
    [/expected primary-expression/, () => 'เขียนคำสั่งไม่ครบ', () => 'ตรงนี้ต้องมีค่า ตัวเลข หรือชื่อตัวแปร ลองตรวจเครื่องหมายที่พิมพ์เกินหรือขาด'],
    [/expected unqualified-id before (.+)/, () => 'มีโค้ดอยู่นอกฟังก์ชัน',
      () => `คำสั่งต้องอยู่ใน ${q('{ }')} ของฟังก์ชัน เช่นใน ${q('setup()')} หรือ ${q('loop()')} อาจมี ${q('}')} เกินก่อนหน้านี้ หรือมี ${q(';')} หลังชื่อฟังก์ชัน`],
    [/expected initializer before (.+)/, () => 'ประกาศไม่ถูกรูปแบบ',
      () => `บรรทัดนี้หรือบรรทัดก่อนอาจลืม ${q(';')} หรือสะกดชนิดข้อมูลผิด`],
    [/expected constructor, destructor, or type conversion before/, () => 'มีคำสั่งอยู่นอกฟังก์ชัน',
      () => `เรียกใช้คำสั่งได้เฉพาะใน ${q('setup()')} / ${q('loop()')} หรือฟังก์ชันอื่น ให้ย้ายคำสั่งเข้าไปในฟังก์ชัน`],
    [/'(.+?)' was not declared in this scope(?:; did you mean '(.+?)')?/, (m) => `ไม่รู้จักชื่อ ${m[1]}`,
      (m) => (m[2] ? `หมายถึง ${q(m[2])} หรือเปล่า? ` : '') + `ชื่อ ${q(m[1])} ยังไม่ได้ประกาศ ตรวจการสะกด (ตัวพิมพ์ใหญ่-เล็กต่างกัน) หรือประกาศตัวแปรก่อนใช้ หรือลืม ${q('#include')}`],
    [/'(.+?)' does not name a type(?:; did you mean '(.+?)')?/, (m) => `ไม่รู้จักชนิดข้อมูล ${m[1]}`,
      (m) => (m[2] ? `หมายถึง ${q(m[2])} หรือเปล่า? ` : '') + `อาจสะกดผิด ลืม ${q('#include')} ไลบรารี หรือเขียนคำสั่งไว้นอกฟังก์ชัน`],
    [/'(.+?)' has not been declared/, (m) => `ไม่รู้จักชื่อ ${m[1]}`, (m) => `${q(m[1])} ยังไม่ได้ประกาศ ตรวจการสะกดหรือ ${q('#include')}`],
    [/fatal error: (RaptorX42350B\.h): No such file or directory/, () => 'โปรแกรมนี้ใช้กับบอร์ด RAPTOR 2350B', () => `เลือกบอร์ดเป็น ${q('RAPTOR 2350B')} ที่แถบด้านบน แล้วตรวจโค้ดอีกครั้ง`],
    [/fatal error: (.+?): No such file or directory/, (m) => `ไม่พบไฟล์/ไลบรารี ${m[1]}`,
      (m) => `ตรวจชื่อใน ${q('#include <' + m[1] + '>')} (ตัวพิมพ์ใหญ่-เล็ก) ไลบรารีที่มีให้: ${q('RaptorX4.h')} ${q('RaptorX4_OPT.h')} ${q('RaptorX4_Gyro.h')} ${q('RaptorX4_Mission.h')}`],
    [/too few arguments to function '(.+?)'/, (m) => 'ใส่ค่าในวงเล็บน้อยเกินไป', (m) => `ฟังก์ชัน ${q(shortFn(m[1]))} ต้องการค่ามากกว่านี้ รูปแบบ: ${q(sig(m[1]))}`],
    [/too many arguments to function '(.+?)'/, (m) => 'ใส่ค่าในวงเล็บมากเกินไป', (m) => `ฟังก์ชัน ${q(shortFn(m[1]))} รับค่าน้อยกว่านี้ รูปแบบ: ${q(sig(m[1]))}`],
    [/no matching function for call to '(.+?)'/, (m) => 'เรียกคำสั่งด้วยค่าที่ไม่ตรง', (m) => `${q(shortFn(m[1]))}: จำนวนหรือชนิดของค่าในวงเล็บไม่ตรงกับที่คำสั่งรับ`],
    [/redefinition of '(.+?)'/, (m) => `ชื่อ ${shortFn(m[1])} ซ้ำ`, () => 'ประกาศตัวแปรหรือฟังก์ชันชื่อนี้ไว้แล้ว (อาจอยู่ในแท็บอื่น) ให้เปลี่ยนชื่อหรือลบอันที่ซ้ำ'],
    [/conflicting declaration '(.+?)'/, () => 'ประกาศชื่อซ้ำแต่ชนิดต่างกัน', () => 'ชื่อนี้ถูกประกาศไว้แล้วด้วยชนิดข้อมูลอื่น ให้ใช้ชื่อใหม่'],
    [/stray '\\?(\d+|.)' in program/, () => 'มีตัวอักษรแปลกในโค้ด',
      () => `อาจมีตัวอักษรไทย เครื่องหมายคำพูดโค้ง ${q('“ ”')} หรือช่องว่างพิเศษ (มักติดมาตอนคัดลอกจากเว็บ/Word) ภาษาไทยใช้ได้เฉพาะใน ${q('"..."')} หรือหลัง ${q('//')}`],
    [/missing terminating (["']) character/, (m) => 'ลืมปิดเครื่องหมายคำพูด', (m) => `ข้อความต้องเปิดและปิดด้วย ${q(m[1])} ในบรรทัดเดียวกัน`],
    [/lvalue required as left operand of assignment/, () => 'ใช้ = ผิดที่', () => `ด้านซ้ายของ ${q('=')} ต้องเป็นตัวแปร ถ้าต้องการเปรียบเทียบให้ใช้ ${q('==')}`],
    [/suggest parentheses around assignment used as truth value/, () => 'ใช้ = ในเงื่อนไข (ควรเป็น ==)', () => `${q('if (a = 1)')} คือกำหนดค่า ไม่ใช่เปรียบเทียบ ให้ใช้ ${q('if (a == 1)')}`],
    [/invalid conversion from '(.+?)' to '(.+?)'/, (m) => 'ชนิดข้อมูลไม่ตรงกัน', (m) => `แปลง ${q(m[1])} เป็น ${q(m[2])} อัตโนมัติไม่ได้`],
    [/cannot convert '(.+?)' to '(.+?)'/, () => 'ชนิดข้อมูลไม่ตรงกัน', (m) => `ใช้ ${q(m[1])} ในที่ที่ต้องการ ${q(m[2])} ไม่ได้`],
    [/invalid operands (of types|to binary expression)/, () => 'ใช้เครื่องหมายกับค่าผิดชนิด', () => `เช่นนำข้อความไปบวก/ลบกับตัวเลข หรือเรียกฟังก์ชันโดยลืม ${q('()')}`],
    [/return-statement with a value, in function returning 'void'/, () => 'ฟังก์ชัน void ส่งค่ากลับไม่ได้', () => `ลบค่าหลัง ${q('return')} หรือเปลี่ยน ${q('void')} เป็นชนิดที่ส่งกลับ เช่น ${q('int')}`],
    [/return-statement with no value, in function returning/, () => 'ฟังก์ชันนี้ต้องส่งค่ากลับ', () => `ใส่ค่าหลัง ${q('return')} เช่น ${q('return 0;')}`],
    [/a function-definition is not allowed here before '\{' token/, () => 'เขียนฟังก์ชันซ้อนในฟังก์ชัน',
      () => `ฟังก์ชันก่อนหน้านี้น่าจะลืมปิด ${q('}')} ให้เติม ${q('}')} ก่อนเริ่มฟังก์ชันนี้`],
    [/'else' without a previous 'if'/, () => 'else ไม่มี if คู่กัน', () => `อาจมี ${q(';')} หลัง ${q('if (...)')} หรือปีกกาไม่ครบ`],
    [/break statement not within loop or switch/, () => 'ใช้ break นอกลูป', () => `${q('break')} ใช้ได้เฉพาะใน for / while / switch`],
    [/continue statement not within a loop/, () => 'ใช้ continue นอกลูป', () => `${q('continue')} ใช้ได้เฉพาะใน for / while`],
    [/jump to case label|crosses initialization of/, () => 'ประกาศตัวแปรใน case', () => `ครอบโค้ดใน case ด้วย ${q('{ }')} หรือประกาศตัวแปรก่อน ${q('switch')}`],
    [/'(.+?)' is not a member of '(.+?)'/, (m) => `${m[2]} ไม่มี ${m[1]}`, () => 'ตรวจการสะกดชื่อคำสั่งหลังจุดหรือ ::'],
    [/'class (.+?)' has no member named '(.+?)'/, (m) => `${m[1]} ไม่มีคำสั่ง ${m[2]}`, () => 'ตรวจการสะกดชื่อคำสั่งหลังจุด (ตัวพิมพ์ใหญ่-เล็ก)'],
    [/request for member '(.+?)' in '(.+?)', which is of non-class type/, (m) => `ใช้ .${m[1]} ไม่ได้`, (m) => `${q(m[2])} ไม่ใช่ออบเจกต์ อาจลืมวงเล็บหรือตั้งชื่อชนแบบอื่น`],
    [/invalid use of void expression|void value not ignored/, () => 'ใช้ค่าจากฟังก์ชัน void', () => 'ฟังก์ชันนี้ไม่ได้ส่งค่ากลับ จึงนำไปเก็บในตัวแปรหรือคำนวณไม่ได้'],
    [/control reaches end of non-void function/, () => 'ฟังก์ชันลืม return', () => `ฟังก์ชันที่ไม่ใช่ ${q('void')} ต้องจบด้วย ${q('return ค่า;')}`],
    [/undefined reference to `(setup|loop)'/, (m) => `ไม่มีฟังก์ชัน ${m[1]}()`, (m) => `ทุกโปรแกรมต้องมี ${q('void setup() { }')} และ ${q('void loop() { }')}`],
    [/undefined reference to `(.+?)'/, (m) => `ไม่พบเนื้อหาของ ${shortFn(m[1])}`, () => 'ประกาศชื่อไว้แต่ไม่ได้เขียนตัวฟังก์ชัน หรือสะกดชื่อไม่ตรงกับที่เขียนไว้'],
    [/multiple definition of `(.+?)'/, (m) => `${shortFn(m[1])} ถูกเขียนซ้ำ`, () => 'มีฟังก์ชัน/ตัวแปรนี้มากกว่า 1 ที่ (เช่นในแท็บอื่น หรือซ้ำกับไลบรารี RaptorX4_Mission.h)'],
    [/(will not fit in region|region `?FLASH'? overflowed|Sketch too big)/i, () => 'โปรแกรมใหญ่เกินหน่วยความจำ', () => 'ลดข้อความยาว ๆ หรืออาร์เรย์ใหญ่ หรือลบโค้ดที่ไม่ได้ใช้'],
    [/variable or field '(.+?)' declared void/, (m) => `ประกาศ ${m[1]} ไม่ถูกต้อง`, () => 'มักเกิดจากชนิดข้อมูลของพารามิเตอร์สะกดผิดหรือไม่รู้จัก'],
  ];

  function strip(s) { return s.replace(/^'|'$/g, '').replace(/ token$/, ''); }
  function shortFn(s) { return s.replace(/\(.*$/, '').split(/[\s*&]+/).pop() + '()'; }
  function sig(s) { const m = s.match(/([\w:~]+\(.*\))/); return m ? m[1] : s; }

  // Tool / upload problems (no file:line)
  const TOOL_RULES = [
    [/No (drive|device) to deploy|Unable to find a board|no upload port|No monitor available|Failed to find a Pico|could not find board/i, 'ไม่พบบอร์ด',
      'เสียบสาย USB-C ให้แน่น (ใช้สายที่ส่งข้อมูลได้) ถ้ายังไม่เจอ: กด BOOT ค้าง แล้วกด RESET ปล่อย จะเห็นไดรฟ์ RPI-RP2 แล้วกดอัปโหลดอีกครั้ง'],
    [/Access is denied|Permission denied|Serial port busy|resource busy|could not open port|cannot open port/i, 'พอร์ตถูกใช้อยู่',
      'ปิด Serial Monitor หรือโปรแกรมอื่นที่เปิดพอร์ตนี้ (Arduino IDE, Thonny) แล้วลองใหม่'],
    [/The system cannot find the file specified.*COM|port .* not found|No such file or directory.*COM/i, 'พอร์ตหายไป',
      'บอร์ดถูกถอดหรือรีเซ็ตระหว่างอัปโหลด เสียบใหม่แล้วลองอีกครั้ง'],
    [/Platform '.+' not found|platform not installed|Error resolving FQBN/i, 'ชุดคอมไพล์ของบอร์ดหาย',
      'ไฟล์ของโปรแกรมไม่ครบ ให้ติดตั้ง Alternative IDE ใหม่'],
    [/Failed uploading|uploading error/i, 'อัปโหลดไม่สำเร็จ',
      'ลองกด BOOT ค้าง กด RESET ปล่อย แล้วอัปโหลดอีกครั้ง หรือลากไฟล์ .uf2 ไปวางในไดรฟ์ RPI-RP2 เอง'],
  ];

  // file:line:col: error|warning|fatal error: message
  const LOC = /^(.*?):(\d+):(?:(\d+):)?\s+(fatal error|error|warning|note):\s+(.*)$/;

  function parse(text, opts = {}) {
    const lines = String(text).replace(/\r/g, '').split('\n');
    const out = [];
    let ctxFn = '';
    let last = null;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const fn = ln.match(/In (?:member )?function '(.+?)':$/);
      if (fn) { ctxFn = fn[1]; continue; }
      const m = ln.match(LOC);
      if (m) {
        const [, file, line, col, sev, msg] = m;
        if (sev === 'note') { if (last) last.raw.push(ln); continue; }
        const rule = RULES.find((r) => r[0].test(msg));
        if (sev === 'warning' && !rule) { last = null; continue; } // only known warnings
        const base = file.split(/[\\/]/).pop();
        if (opts.files && !opts.files.includes(base) && sev !== 'fatal error') {
          // error inside a library header: still show it, but point at the library file
        }
        const mm = rule ? msg.match(rule[0]) : null;
        last = {
          severity: sev === 'warning' ? 'warning' : 'error',
          file: base, path: file, line: +line, col: col ? +col : 1, fn: ctxFn,
          title: rule ? rule[1](mm) : 'ข้อผิดพลาด',
          explain: rule ? rule[2](mm) : 'ดูข้อความต้นฉบับด้านล่าง',
          known: !!rule, msg, raw: [ln],
        };
        out.push(last);
        continue;
      }
      // linker errors: "...: undefined reference to `x'"
      const lk = ln.match(/(undefined reference to `.+?'|multiple definition of `.+?'|will not fit in region.*|region `?FLASH'? overflowed.*)/);
      if (lk) {
        const rule = RULES.find((r) => r[0].test(lk[1]));
        const mm = rule && lk[1].match(rule[0]);
        if (rule && !out.some((e) => e.msg === lk[1])) {
          last = { severity: 'error', file: null, line: 0, col: 0, fn: '', title: rule[1](mm), explain: rule[2](mm), known: true, msg: lk[1], raw: [ln] };
          out.push(last);
        }
        continue;
      }
      // source excerpt / caret lines belong to the last diagnostic
      if (last && /^\s*(\d+\s*\|.*|\|.*|\s+\^.*|[~^ ]+)$/.test(ln) && ln.trim()) { last.raw.push(ln); continue; }
      if (ln.trim() && !/^(Error during build|exit status|Compilation error|Sketch uses|Global variables|Multiple libraries|  Used:|  Not used:|Used library|Using library)/.test(ln)) last = null;
    }
    // drop duplicates (same line + same title)
    const seen = new Set();
    const uniq = out.filter((e) => { const k = e.file + ':' + e.line + ':' + e.title; if (seen.has(k)) return false; seen.add(k); return true; });
    if (!uniq.length) {
      for (const [re, title, explain] of TOOL_RULES) {
        const hit = lines.find((l) => re.test(l));
        if (hit) { uniq.push({ severity: 'error', file: null, line: 0, col: 0, title, explain, known: true, msg: hit, raw: [hit], tool: true }); break; }
      }
    }
    return uniq;
  }

  const api = { parse, RULES, TOOL_RULES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThaiErrors = api;
})(typeof window !== 'undefined' ? window : globalThis);
