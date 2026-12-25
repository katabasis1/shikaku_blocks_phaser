// Текст как в Godot 4: раскладка строк (autowrap OFF/ARBITRARY/WORD/WORD_SMART, обрезка с «…») и растеризация
// на canvas 2D в порядке Godot: тень (с обводкой shadow_outline_size) -> обводка (outline_size) -> заливка.
// Обводка Godot — ширина outline_size, по центру контура (= lineWidth canvas), скругления — round.
export const AUTOWRAP_OFF = 0, AUTOWRAP_ARBITRARY = 1, AUTOWRAP_WORD = 2, AUTOWRAP_WORD_SMART = 3;
export const OVERRUN_NO_TRIMMING = 0, OVERRUN_TRIM_CHAR = 1, OVERRUN_TRIM_WORD = 2, OVERRUN_TRIM_ELLIPSIS = 3, OVERRUN_TRIM_WORD_ELLIPSIS = 4;

function break_arbitrary(font, size, word, max_w, out) {
  let cur = '';
  for (const ch of word) {
    if (cur && font.width(cur + ch, size) > max_w) { out.push(cur); cur = ch; } else cur += ch;
  }
  return cur;
}

// Разбить текст на строки. max_w <= 0 или mode OFF — только по \n.
export function wrap_lines(font, size, text, max_w, mode) {
  const paras = String(text).split('\n');
  if (mode === AUTOWRAP_OFF || !(max_w > 0)) return paras;
  const out = [];
  for (const p of paras) {
    if (mode === AUTOWRAP_ARBITRARY) { const rest = break_arbitrary(font, size, p, max_w, out); out.push(rest); continue; }
    const words = p.split(/( +)/); // сохраняем пробелы
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!w) continue;
      const isSpace = /^ +$/.test(w);
      const cand = cur + w;
      if (isSpace || !cur || font.width(cand.replace(/ +$/, ''), size) <= max_w) {
        if (!cur && isSpace) continue; // пробел в начале перенесённой строки Godot съедает
        if (!cur && !isSpace && font.width(w, size) > max_w && mode === AUTOWRAP_WORD_SMART) {
          cur = break_arbitrary(font, size, w, max_w, out);
          continue;
        }
        cur = cand;
      } else {
        out.push(cur.replace(/ +$/, ''));
        if (mode === AUTOWRAP_WORD_SMART && font.width(w, size) > max_w) cur = break_arbitrary(font, size, w, max_w, out);
        else cur = w;
      }
    }
    out.push(cur.replace(/ +$/, ''));
  }
  return out;
}

export function trim_ellipsis(font, size, line, max_w) {
  if (font.width(line, size) <= max_w) return line;
  const chars = [...line];
  while (chars.length && font.width(chars.join('') + '…', size) > max_w) chars.pop();
  return chars.join('').replace(/ +$/, '') + '…';
}

// Растеризация блока текста. spec: {font, size, lines:[{s, x, y}] (y — базовая линия), color, outline_size,
// outline_color, shadow_color, shadow_x, shadow_y, shadow_outline, w, h, only_outline}
// Возвращает {canvas, ox, oy} — холст и смещение его левого верхнего угла в локальных единицах.
let _scratch = null;
export function rasterize_text(spec, scale, canvas = null) {
  const pad = Math.ceil(Math.max(spec.outline_size || 0, (spec.shadow_outline || 0) + Math.max(Math.abs(spec.shadow_x || 0), Math.abs(spec.shadow_y || 0))) / 2 + 4);
  const asc = spec.font.ascent * spec.size, desc = spec.font.descent * spec.size;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of spec.lines) {
    const w = spec.font.width(l.s, spec.size);
    x0 = Math.min(x0, l.x); x1 = Math.max(x1, l.x + w);
    y0 = Math.min(y0, l.y - asc); y1 = Math.max(y1, l.y + desc);
  }
  if (!isFinite(x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const cw = Math.max(1, Math.ceil((x1 - x0) * scale)), ch = Math.max(1, Math.ceil((y1 - y0) * scale));
  if (!canvas) canvas = document.createElement('canvas');
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
  ctx.font = spec.font.css(spec.size);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const css = (c) => `rgba(${Math.round(Math.min(1, Math.max(0, c.r)) * 255)},${Math.round(Math.min(1, Math.max(0, c.g)) * 255)},${Math.round(Math.min(1, Math.max(0, c.b)) * 255)},${Math.min(1, Math.max(0, c.a))})`;
  const sc = spec.shadow_color;
  if (sc && sc.a > 0) {
    // Тень Godot: обводка тени (если shadow_outline > 0) и сама тень, обе цветом тени, со смещением.
    // Рисуем непрозрачно на отдельном холсте и переносим с альфой, чтобы перекрытия не темнели.
    const s = _scratch || (_scratch = document.createElement('canvas'));
    s.width = cw; s.height = ch;
    const sx = s.getContext('2d');
    sx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
    sx.font = ctx.font; sx.textBaseline = 'alphabetic'; sx.lineJoin = 'round'; sx.lineCap = 'round';
    const opaque = css({ r: sc.r, g: sc.g, b: sc.b, a: 1 });
    sx.fillStyle = opaque; sx.strokeStyle = opaque;
    const so = spec.shadow_outline || 0;
    for (const l of spec.lines) {
      const px = l.x + (spec.shadow_x || 0), py = l.y + (spec.shadow_y || 0);
      if (so > 0) { sx.lineWidth = so; sx.strokeText(l.s, px, py); }
      sx.fillText(l.s, px, py);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(1, sc.a); ctx.drawImage(s, 0, 0); ctx.restore();
  }
  const oc = spec.outline_color;
  if ((spec.outline_size || 0) > 0 && oc && oc.a > 0) {
    ctx.strokeStyle = css(oc); ctx.lineWidth = spec.outline_size;
    for (const l of spec.lines) ctx.strokeText(l.s, l.x, l.y);
  }
  if (!spec.only_outline && spec.color && spec.color.a > 0) {
    ctx.fillStyle = css(spec.color);
    for (const l of spec.lines) ctx.fillText(l.s, l.x, l.y);
  }
  return { canvas, ox: x0, oy: y0, w: cw / scale, h: ch / scale };
}

export function text_key(spec) {
  const c = (x) => (x ? `${x.r.toFixed(3)},${x.g.toFixed(3)},${x.b.toFixed(3)},${x.a.toFixed(3)}` : '-');
  return [spec.font.family, spec.size, spec.lines.map((l) => `${l.x.toFixed(1)}:${l.y.toFixed(1)}:${l.s}`).join('\u0001'), c(spec.color),
    spec.outline_size || 0, c(spec.outline_color), c(spec.shadow_color), spec.shadow_x || 0, spec.shadow_y || 0, spec.shadow_outline || 0, spec.only_outline ? 1 : 0].join('|');
}
