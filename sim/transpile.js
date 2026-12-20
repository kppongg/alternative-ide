// แปลงโค้ด Arduino C (ชุดย่อย) เป็น JavaScript แบบ async เพื่อรันในตัวจำลอง
// รองรับ: ตัวแปร/อาร์เรย์, ฟังก์ชัน, if/for/while/do/switch, #define ค่าคงที่, cast พื้นฐาน, ชื่อภาษาไทย
// ไม่รองรับ: pointer, struct/class, template, การหารจำนวนเต็มแบบ C (ใช้หารทศนิยม)
// คำสั่งหรือวัตถุที่ไม่รู้จักจะกลายเป็นตัวแทนที่ไม่ทำอะไร (แจ้งรายชื่อใน stubs)
(function (root) {
  const ID = '[\\p{L}\\p{M}_][\\p{L}\\p{M}\\p{N}_]*';
  const INT_T = '(?:unsigned\\s+long\\s+long|unsigned\\s+long|unsigned\\s+int|unsigned\\s+char|unsigned\\s+short|unsigned|long\\s+long|long\\s+int|long|int|short|byte|word|size_t|u?int(?:8|16|32|64)_t|char)';
  const NUM_T = `(?:${INT_T}|float|double|bool|boolean|String|void)`;
  const TYPE = `(?:const\\s+)?(?:static\\s+)?(?:volatile\\s+)?(?:signed\\s+)?${NUM_T}(?![\\p{L}\\p{N}_])`;
  const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'return', 'sizeof', 'function', 'catch', 'do', 'else', 'case', 'await', 'new', 'typeof']);
  const SYNC = new Set(['Number', 'abs', 'labs', 'min', 'max', 'constrain', 'map', 'sqrt', 'pow', 'fabs', 'fabsf', 'sq', 'sin', 'cos', 'tan', 'atan', 'atan2', 'floor', 'ceil', 'round', 'log', 'log10', 'exp', 'fmod', 'fmodf', 'random', 'String', '__i', '__arr', '__fill', '__len', '__stub', 'radians', 'degrees', 'isnan', 'F', 'bitRead', 'bit', 'millis', 'micros']);
  const JS_WORDS = ['let', 'var', '__a', 'const', 'async', 'function', 'await', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'true', 'false', 'null', 'new', 'typeof', 'Math', 'Number', 'String', 'Array', 'Object', 'undefined', 'NaN', 'Infinity', 'this', 'api', 'use', 'strict', 'of', 'in'];
  const NUM_T_RE = new RegExp(`^${NUM_T}$`);

  function stripComments(src) {
    let out = '', i = 0;
    while (i < src.length) {
      const c = src[i], n = src[i + 1];
      if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); const chunk = src.slice(i, e < 0 ? src.length : e + 2); out += chunk.replace(/[^\n]/g, ' '); i = e < 0 ? src.length : e + 2; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1; while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
        out += src.slice(i, j + 1); i = j + 1; continue;
      }
      out += c; i++;
    }
    return out;
  }

  // index ของวงเล็บปิดที่คู่กับวงเล็บเปิดที่ i (ข้ามสตริง)
  function match(s, i) {
    const open = s[i], close = { '(': ')', '{': '}', '[': ']' }[open];
    let d = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '"' || c === "'") { j++; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; } continue; }
      if (c === open) d++;
      else if (c === close) { d--; if (d === 0) return j; }
    }
    return -1;
  }
  function splitTop(s) {
    const parts = []; let d = 0, cur = '';
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (c === '"' || c === "'") { let k = j + 1; while (k < s.length && s[k] !== c) { if (s[k] === '\\') k++; k++; } cur += s.slice(j, k + 1); j = k; continue; }
      if ('([{'.includes(c)) d++;
      if (')]}'.includes(c)) d--;
      if (c === ',' && d === 0) { parts.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) parts.push(cur);
    return parts;
  }
  const isStr = (s, i) => {
    let q = null;
    for (let j = s.lastIndexOf('\n', i) + 1; j < i; j++) { const c = s[j]; if (q) { if (c === '\\') j++; else if (c === q) q = null; } else if (c === '"' || c === "'") q = c; }
    return !!q;
  };

  function transpile(src) {
    const warn = [];
    let s = stripComments(src.replace(/\r\n?/g, '\n'));
    const headers = [], defines = [], objs = [], enums = [];
    // ---- preprocessor
    s = s.replace(/^[ \t]*#[ \t]*(\w+)(.*)$/gm, (m, d, rest) => {
      if (d === 'include') { const h = rest.match(/[<"]([^>"]+)[>"]/); if (h) headers.push(h[1]); return ''; }
      if (d === 'define') {
        const mm = rest.match(new RegExp(`^\\s+(${ID})\\s+(.+)$`, 'u'));
        if (mm) { defines.push(mm[1]); return `var ${mm[1]} = ${mm[2].trim()};`; }
      }
      return '';
    });
    // enum { A, B = 5, C };  ->  var A = 0, B = 5, C = 6;   (ชื่อชนิดของ enum ใช้เป็นตัวแปรแบบ int ได้)
    s = s.replace(new RegExp(`\\benum\\s*(?:class\\s+)?(${ID})?\\s*(?::\\s*\\w+\\s*)?\\{([^}]*)\\}\\s*(${ID})?\\s*;`, 'gu'), (m, tn, body, v) => {
      let n = -1; const out = [];
      for (const part of body.split(',')) {
        const mm = part.trim().match(new RegExp(`^(${ID})\\s*(?:=\\s*(.+))?$`, 'u'));
        if (!mm) continue;
        n = mm[2] !== undefined ? mm[2].trim() : (typeof n === 'number' ? n + 1 : `(${n}) + 1`);
        if (/^-?\d+$/.test(String(n))) n = +n;
        defines.push(mm[1]); out.push(`${mm[1]} = ${n}`);
      }
      if (tn) enums.push(tn);
      return (out.length ? `var ${out.join(', ')};` : '') + (v ? ` let ${v} = 0;` : '');
    });
    if (enums.length) s = s.replace(new RegExp(`\\b(?:enum\\s+)?(${enums.join('|')})\\s+(?=${ID}\\s*[=;,\\[)])`, 'gu'), 'int ');
    if (/\bstruct\b|\bclass\b|->|\btemplate\b|\btypedef\b/.test(s)) warn.push('ตัวจำลองยังไม่รองรับ struct / class / pointer');
    s = s.replace(/\b(?:inline|extern|IRAM_ATTR|PROGMEM)\b\s*/g, '');
    s = s.replace(/\bF\s*\(\s*("(?:[^"\\]|\\.)*")\s*\)/g, (m, q) => q);
    s = s.replace(/(\d)(?:UL|ul|L|l|U|u|f|F)\b/g, (m, d) => d);
    s = s.replace(/\bNULL\b/g, 'null').replace(/\byield\s*\(/g, '__y(');
    s = s.replace(/\bsizeof\s*\(/g, '__len(').replace(new RegExp(`\\bsizeof\\s+(${ID})`, 'gu'), (m, n) => `__len(${n})`);
    // วัตถุของไลบรารีอื่น เช่น  U8G2_SH1107 oled(U8G2_R0);  -> ตัวแทนที่ไม่ทำอะไร
    s = s.replace(new RegExp(`^([ \\t]*)([A-Z]\\w*)\\s+(${ID})\\s*(\\([^;{]*\\))?\\s*;`, 'gmu'), (m, ws, cls, name) => {
      if (NUM_T_RE.test(cls)) return m;
      objs.push(name); return `${ws}const ${name} = __stub("${name}");`;
    });

    const userFns = new Set(), declared = new Set([...defines, ...objs]);
    // ---- นิยามฟังก์ชันและต้นแบบ
    // C++ มีฟังก์ชันชื่อซ้ำได้ (overload) เช่น FFe(enc) กับ FFe(speed, enc): นับก่อน แล้วตั้งชื่อใหม่ + ตัวเลือกตามจำนวน/ชนิดค่า
    const defRe = new RegExp(`(^|[;}\\n])(\\s*)${TYPE}\\s*[&*]?\\s+(${ID})\\s*\\(([^()]*)\\)\\s*(\\{|;)`, 'gmu');
    const defCount = {};
    for (const m of s.matchAll(defRe)) if (m[5] === '{' && !KEYWORDS.has(m[3])) defCount[m[3]] = (defCount[m[3]] || 0) + 1;
    const overloads = {}, protoDefs = {};
    s = s.replace(new RegExp(`(^|[;}\\n])(\\s*)${TYPE}\\s*[&*]?\\s+(${ID})\\s*\\(([^()]*)\\)\\s*(\\{|;)`, 'gmu'), (m, pre, ws, name, params, end) => {
      if (KEYWORDS.has(name)) return m;
      userFns.add(name);
      const raw = params.trim() === '' || params.trim() === 'void' ? [] : splitTop(params);
      // ค่าตั้งต้นที่เขียนไว้ในต้นแบบ  void FTurn(int Box, char SpinLR, int PlusEncoder = 0);  ใช้กับตัวฟังก์ชันที่นิยามทีหลัง
      if (end === ';') { if (raw.some((p) => p.includes('='))) protoDefs[name + '/' + raw.length] = raw.map((p) => (p.includes('=') ? p.slice(p.indexOf('=') + 1).trim() : null)); return pre + ws; }
      const pd = protoDefs[name + '/' + raw.length];
      if (pd) raw.forEach((p, k) => { if (!p.includes('=') && pd[k] != null) raw[k] = p + ' = ' + pd[k]; });
      const ps = raw.map((p) => {
        const [decl, def] = p.split('=');
        const nm = (decl.match(new RegExp(`(${ID})\\s*(?:\\[\\s*\\])?\\s*$`, 'u')) || [])[1] || '_';
        declared.add(nm);
        return def !== undefined ? `${nm} = ${def.trim()}` : nm;
      });
      let fname = name;
      if (defCount[name] > 1) {
        const list = overloads[name] || (overloads[name] = []);
        fname = `${name}__ov${list.length}`;
        list.push({ fname, min: raw.filter((p) => !p.includes('=')).length, max: raw.length,
          chr: raw.map((p) => /^\s*(?:const\s+)?(?:unsigned\s+)?char\s+\w/.test(p) && !/[*\[]/.test(p.split('=')[0])) });
        userFns.add(fname);
      }
      return `${pre}${ws}async function ${fname}(${ps.join(', ')}) {`;
    });

    // ---- cast: (int)x -> __i(x), (float)x -> x
    s = s.replace(new RegExp(`\\(\\s*(?:const\\s+)?(?:signed\\s+)?(${NUM_T})\\s*\\)\\s*`, 'gu'), (m, t, off) => {
      if (isStr(s, off)) return m;
      return /float|double/.test(t) ? '' : /bool/.test(t) ? '!!' : '__i ';
    });
    {
      let out = '', i = 0;
      while (true) {
        const k = s.indexOf('__i ', i);
        if (k < 0) { out += s.slice(i); break; }
        out += s.slice(i, k) + '__i';
        let j = k + 4;
        if (s[j] === '(') { i = j; continue; }
        const st = j;
        const idm = s.slice(j).match(new RegExp(`^(?:-?[\\d.]+|${ID}(?:\\s*\\.\\s*${ID})*)`, 'u'));
        if (idm) j += idm[0].length;
        while (s[j] === '(' || s[j] === '[') { const e = match(s, j); if (e < 0) break; j = e + 1; }
        out += '(' + s.slice(st, j) + ')';
        i = j;
      }
      s = out;
    }

    // ---- cast แบบฟังก์ชัน: float(x), int(x)
    s = s.replace(/(?<![\w.])(float|double)\s*\(/g, 'Number(').replace(/(?<![\w.])(int|long|byte|word)\s*\(/g, '__i(');

    // ---- การประกาศตัวแปร: TYPE a = 1, b[3], c[] = {..};
    {
      const re = new RegExp(`(^|[;{}(\\n])(\\s*)(${TYPE})\\s+(?=${ID})`, 'gmu');
      let out = '', last = 0, m;
      while ((m = re.exec(s))) {
        const start = m.index + m[1].length + m[2].length;
        if (isStr(s, start)) continue;
        let j = re.lastIndex, d = 0;
        for (; j < s.length; j++) {
          const c = s[j];
          if (c === '"' || c === "'") { j++; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; } continue; }
          if ('([{'.includes(c)) d++;
          else if (')]}'.includes(c)) { if (d === 0) break; d--; }
          else if (c === ';' && d === 0) break;
        }
        const body = s.slice(re.lastIndex, j);
        const isConst = /^const\b/.test(m[3]);
        const isStrT = /String/.test(m[3]);
        const decls = splitTop(body).map((dcl) => {
          const eq = dcl.indexOf('=');
          let lhs = (eq < 0 ? dcl : dcl.slice(0, eq)).trim().replace(/^[&*]+/, '');
          let rhs = eq < 0 ? null : dcl.slice(eq + 1).trim();
          const dims = [];
          lhs = lhs.replace(/\[([^\]]*)\]/g, (_, n) => { dims.push(n.trim()); return ''; }).trim();
          declared.add(lhs);
          if (rhs && rhs.startsWith('{')) rhs = rhs.replace(/\{/g, '[').replace(/\}/g, ']');
          if (rhs === null) {
            if (dims.length) rhs = `__arr(${dims.map((x) => x || 0).join(', ')})`;
            else rhs = isStrT ? '""' : '0';
          } else if (dims.length && rhs.startsWith('[') && dims[0]) {
            rhs = `__fill(${rhs}, ${dims[0]})`;
          }
          return `${lhs} = ${rhs}`;
        });
        out += s.slice(last, start) + (isConst ? 'const ' : 'let ') + decls.join(', ');
        last = j;
        re.lastIndex = j;
      }
      s = out + s.slice(last);
    }

    // ---- await หน้าการเรียกฟังก์ชัน
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}_.$])()(${ID})(\\s*)\\(`, 'gmu'), (m, pre, name, ws, off) => {
      if (KEYWORDS.has(name) || SYNC.has(name) || isStr(s, off + pre.length)) return m;
      if (/function\s*$/.test(s.slice(Math.max(0, off - 12), off + pre.length))) return m;
      return `${pre}await ${name}${ws}(`;
    });
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}_.$])()(${ID})(\\s*\\.\\s*${ID}\\s*\\()`, 'gmu'), (m, pre, obj, rest, off) => (isStr(s, off + pre.length) || obj === 'await' ? m : `${pre}await ${obj}${rest}`));

    // ---- ทุกลูปปล่อยเวลาให้ตัวจำลอง
    {
      const doEnds = new Set();
      const re = /\b(while|for|do)\b/g;
      let m;
      const ins = [];
      while ((m = re.exec(s))) {
        if (isStr(s, m.index)) continue;
        if (m[1] === 'do') {
          const b = s.slice(re.lastIndex).search(/\S/) + re.lastIndex;
          if (s[b] === '{') { const e = match(s, b); doEnds.add(e); ins.push([b + 1, ' await __y();']); }
          continue;
        }
        const p = s.indexOf('(', re.lastIndex);
        if (p < 0) continue;
        let k = m.index - 1; while (k >= 0 && /\s/.test(s[k])) k--;
        if (m[1] === 'while' && doEnds.has(k)) continue;
        const e = match(s, p);
        if (e < 0) continue;
        let b = e + 1; while (b < s.length && /\s/.test(s[b])) b++;
        if (s[b] === '{') ins.push([b + 1, ' await __y();']);
        else if (s[b] === ';') ins.push([b, b + 1, '{ await __y(); }']);
        else {
          let j = b, d = 0;
          for (; j < s.length; j++) { const c = s[j]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === ';' && d === 0) break; }
          ins.push([b, '{ await __y(); ']); ins.push([j + 1, ' }']);
        }
      }
      ins.sort((a, b) => b[0] - a[0]);
      for (const x of ins) {
        if (x.length === 3) s = s.slice(0, x[0]) + x[2] + s.slice(x[1]);
        else s = s.slice(0, x[0]) + x[1] + s.slice(x[0]);
      }
    }
    // ตัวเลือก overload: ตรงจำนวนค่าก่อน และถ้าพารามิเตอร์เป็น char ต้องได้ตัวอักษร ('l') ไม่ใช่ตัวเลข
    for (const [name, list] of Object.entries(overloads)) {
      const conds = list.map((o) => {
        const c = [`__a.length >= ${o.min}`, `__a.length <= ${o.max}`];
        o.chr.forEach((isChr, k) => { if (list.some((p) => p !== o && p.chr[k] !== isChr)) c.push(isChr ? `typeof __a[${k}] === "string"` : `(__a.length <= ${k} || typeof __a[${k}] !== "string")`); });
        return `  if (${c.join(' && ')}) return ${o.fname}(...__a);`;
      });
      s += `\nasync function ${name}(...__a) {\n${conds.join('\n')}\n  return ${list[list.length - 1].fname}(...__a);\n}\n`;
    }
    return { js: s, headers, userFns: [...userFns], declared: [...declared], warn };
  }

  // สร้างโปรแกรม: async function(api) ที่คืน { setup, loop, ... }
  function build(src, apiNames) {
    const t = transpile(src);
    const skip = new Set([...t.userFns, ...t.declared]);
    const names = apiNames.filter((n) => !skip.has(n));
    const known = new Set([...skip, ...apiNames, ...JS_WORDS]);
    const unknown = new Set();
    const plain = t.js.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
    for (const m of plain.matchAll(new RegExp(`(^|[^\\p{L}\\p{N}_.$])(${ID})`, 'gmu'))) if (!known.has(m[2])) unknown.add(m[2]);
    const stubs = [...unknown];
    const hooks = ['setup', 'loop', 'WF', 'WB', 'DF', 'DB'].filter((n) => t.userFns.includes(n));
    const stubDecl = stubs.length ? `let ${stubs.map((n) => `${n} = __stub("${n}")`).join(', ')};\n` : '';
    const body = `"use strict";\nlet { ${names.join(', ')} } = api;\n${stubDecl}${t.js}\nreturn { ${hooks.join(', ')} };`;
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    try { return { ...t, fn: new AsyncFunction("api", body), js: body, stubs }; } catch (e) { return { ...t, error: e, js: body, stubs }; }
  }

  const api = { transpile, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RX4Transpile = api;
})(typeof window !== 'undefined' ? window : globalThis);
