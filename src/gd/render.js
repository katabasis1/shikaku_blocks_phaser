// Отрисовка дерева узлов (gd/*) в WebGL2 — своим батчером внутри Phaser.GameObjects.Extern (main.js).
// Семантика — как RendererCanvasCull Godot 4: слои CanvasLayer по layer; внутри холста — обход дерева,
// show_behind_parent — до родителя, затем стабильная сортировка по глобальному z_index; modulate наследуется
// (self_modulate — только свой), предок с итоговой альфой < 0.007 отсекает поддерево; clip_contents — scissor;
// обычный Node между CanvasItem разрывает наследование (преобразование/modulate/z/клип), top_level — тоже.
// Материалы: ShaderMaterial (src/shaders/*.js, обёртка shader_prelude.js), CanvasItemMaterial.blend_mode.
// Всё в премультиплицированной альфе: blend_mix = ONE, ONE_MINUS_SRC_ALPHA.
import { Node, CanvasItem, CanvasLayer, SceneTree } from './node.js';
import { Control } from './control.js';
import { ShaderMaterial, CanvasItemMaterial, CanvasTexture2D } from './resources.js';
import { rasterize_text, text_key } from './text.js';
import { VERT_SRC, FRAG_PRELUDE, FRAG_DEFAULT } from './shader_prelude.js';
import { SubViewport, ViewportTexture, UPDATE_DISABLED, UPDATE_ONCE, CLEAR_MODE_NEVER, CLEAR_MODE_ONCE } from './viewport.js';
import * as G from './render_geom.js';
import { Perf } from '../core/perf.js';

// F — float на вершину; MAXV — предел вершин одного куска геометрии (защита); RING — пар буферов по кругу.
const F = 10, MAXV = 65532, RING = 4;
const WHITE_TI = { u0: 0, v0: 0, u1: 1, v1: 1, w: 1, h: 1 };
// CanvasItem.TextureFilter Godot: 0 — как у родителя, 2 — LINEAR, 3..6 — *_WITH_MIPMAPS (NEAREST/LINEAR, анизотропные).
const TF_LINEAR = 2, TF_NEAREST_MIPMAPS = 3;

export class Renderer {
  constructor(gl) {
    this.gl = gl;
    this.zoom = 1;        // px холста на единицу игры
    this.time = 0;        // TIME шейдеров (сброс каждые 3600 с)
    this.frame = 0;
    this.images = new Map();     // key -> { src (img/canvas), gl, w, h, frames: {name: {x,y,w,h}} }
    this.ctex = new WeakMap();   // CanvasTexture2D -> { gl, ver, w, h }
    this.stex = new WeakMap();   // Texture2D (для sampler2D-униформ) -> { gl, w, h, mip }
    this.text = new Map();       // text_key -> { gl, w, h, ox, oy, scale, last }
    this.progs = new Map();
    this.vps = [];               // SubViewport этого кадра
    this.stats = { draws: 0, verts: 0 };
    this._init();
  }

  // ------------------------------------------------------------------ ресурсы
  add_image(key, src, frames = null) {
    const e = { src, gl: null, w: src.width, h: src.height, frames: frames || null };
    this.images.set(key, e);
    return e;
  }
  _init() {
    const gl = this.gl;
    // Геометрия всего холста копится в одном массиве и заливается в GPU ОДИН раз за проход (_submit), затем
    // рисуется пачками со смещением. Раньше каждая пачка (~30 за кадр) делала bufferSubData в один и тот же буфер
    // на 2,6 МБ, который GPU ещё читал: в Safari (WebGL поверх Metal, ANGLE) это каждый раз новый буфер в памяти,
    // а после 64 МБ за кадр — ожидание GPU. На iPhone X ~5 к/с при любом качестве. Теперь — bufferData (старое
    // содержимое отбрасывается, без копирования) в одну из RING пар буферов по кругу, индексы 32-битные.
    this.vdata = new Float32Array(F * 8192);
    this.idata = new Uint32Array(8192 * 3);
    this.ring = [];
    const S = F * 4;
    for (let i = 0; i < RING; i++) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, S, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, S, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, S, 16);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, S, 24);
      this.ring.push({ vao, vbo, ibo });
    }
    this.ring_i = 0;
    this.cmds = [];   // пачки прохода: { st (состояние _state), i0, n }
    this.i0 = 0;      // начало текущей пачки в idata
    gl.bindVertexArray(null);
    this.white = this._tex_from(null);
    // Mipmap для картинок (атлас иконок): у текстуры свой фильтр LINEAR, а узлам с texture_filter *_WITH_MIPMAPS
    // (Godot: TEXTURE_FILTER_LINEAR_WITH_MIPMAPS, иконки 128–256 px в кнопках 28–60 px) — объект-сэмплер с mipmap.
    this.mipped = new WeakSet();
    this.smp_mip = gl.createSampler();
    gl.samplerParameteri(this.smp_mip, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.samplerParameteri(this.smp_mip, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(this.smp_mip, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(this.smp_mip, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.def = this._program('__default', FRAG_DEFAULT, null);
    this.nv = 0; this.ni = 0;
    this.cur = null; // текущее состояние батча
  }
  _tex_from(src, mip = false) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (src) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); Perf.upload(src.width * src.height); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip && src) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  // Картинка с готовой цепочкой mipmap, но фильтром LINEAR (mipmap включает только smp_mip).
  _tex_mipped(src) {
    const gl = this.gl, t = this._tex_from(src);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.mipped.add(t);
    return t;
  }
  _reupload(t, src) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    Perf.upload(src.width * src.height);
  }
  // Область текстуры: { gl, u0, v0, u1, v1, w, h } (w, h — размер в пикселях текстуры Godot).
  texinfo(t) {
    if (!t) return { gl: this.white, ...WHITE_TI };
    if (t instanceof ViewportTexture) {
      const g = t._vp._gl;
      return { gl: g ? g.tex : this.white, u0: 0, v0: 0, u1: 1, v1: 1, w: t._vp.size.x, h: t._vp.size.y };
    }
    if (t instanceof CanvasTexture2D) {
      if (t._build) t._build();
      let e = this.ctex.get(t);
      const cv = t.canvas;
      if (!e) { e = { gl: this._tex_from(cv), ver: t._ver }; this.ctex.set(t, e); }
      else if (e.ver !== t._ver) { this._reupload(e.gl, cv); e.ver = t._ver; }
      return { gl: e.gl, u0: 0, v0: 0, u1: 1, v1: 1, w: cv.width, h: cv.height };
    }
    const im = this.images.get(t.key);
    if (!im) return { gl: this.white, ...WHITE_TI, w: t.get_width() || 1, h: t.get_height() || 1 };
    if (!im.gl) im.gl = this._tex_mipped(im.src);
    const fr = t.frame != null && im.frames ? im.frames[t.frame] : null;
    if (!fr) return { gl: im.gl, u0: 0, v0: 0, u1: 1, v1: 1, w: im.w, h: im.h };
    return { gl: im.gl, u0: fr.x / im.w, v0: fr.y / im.h, u1: (fr.x + fr.w) / im.w, v1: (fr.y + fr.h) / im.h, w: fr.w, h: fr.h };
  }
  // Отдельная GL-текстура под sampler2D-униформу (из атласа вырезается кадр; mipmap по подсказке шейдера).
  sampler_tex(t, mip) {
    if (!t) return { gl: this.white, w: 1, h: 1 };
    if (t instanceof ViewportTexture || t instanceof CanvasTexture2D) { const ti = this.texinfo(t); return { gl: ti.gl, w: ti.w, h: ti.h }; }
    let e = this.stex.get(t);
    if (e) return e;
    const im = this.images.get(t.key);
    if (!im) return { gl: this.white, w: 1, h: 1 };
    const fr = t.frame != null && im.frames ? im.frames[t.frame] : { x: 0, y: 0, w: im.w, h: im.h };
    // Кадр грузится из картинки напрямую (WebGL2 UNPACK_SKIP_*), без промежуточного canvas 2D: тот хранит цвет
    // умноженным на альфу, и на полупрозрачных краях иконки терялась точность (ступеньки по контуру).
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, im.w);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, fr.x);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, fr.y);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fr.w, fr.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, im.src);
    Perf.upload(fr.w * fr.h);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    e = { gl: tex, w: fr.w, h: fr.h };
    this.stex.set(t, e);
    return e;
  }

  // ------------------------------------------------------------------ шейдеры
  _compile(type, src, name) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('shader', name, gl.getShaderInfoLog(s));
    return s;
  }
  _program(name, frag, def) {
    const gl = this.gl, p = gl.createProgram();
    gl.attachShader(p, this._vs || (this._vs = this._compile(gl.VERTEX_SHADER, VERT_SRC, 'vertex')));
    gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, frag, name));
    ['a_pos', 'a_uv', 'a_tuv', 'a_color'].forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('link', name, gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const base = info.name.replace(/\[0\]$/, '');
      u[base] = gl.getUniformLocation(p, info.name);
    }
    const pr = { p, u, def, name };
    this.progs.set(name, pr);
    return pr;
  }
  prog_for(shader) {
    const d = shader && shader.def;
    if (!d) return this.def;
    return this.progs.get(d.name) || this._program(d.name, FRAG_PRELUDE + d.frag, d);
  }

  // ------------------------------------------------------------------ батч
  _state(prog, tex, ti, mat, clip, blend, mip = false) {
    const c = this.cur;
    if (c && c.prog === prog && c.tex === tex && c.mat === mat && c.blend === blend && c.mip === mip && clip_eq(c.clip, clip)) return;
    this.flush();
    this.cur = { prog, tex, ti, mat, clip, blend, mip };
  }
  // Закрыть текущую пачку (рисуется в _submit).
  flush() {
    const c = this.cur;
    if (c && this.ni > this.i0) this.cmds.push({ st: c, i0: this.i0, n: this.ni - this.i0 });
    this.i0 = this.ni;
  }
  // Залить геометрию прохода одним bufferData и нарисовать пачки.
  _submit() {
    const cmds = this.cmds;
    if (!cmds.length) { this.nv = 0; this.ni = 0; this.i0 = 0; return; }
    const gl = this.gl, R = this.ring[this.ring_i];
    this.ring_i = (this.ring_i + 1) % RING;
    gl.bindVertexArray(R.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, R.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vdata.subarray(0, this.nv * F), gl.STREAM_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.idata.subarray(0, this.ni), gl.STREAM_DRAW);
    this.stats.verts += this.nv;
    for (const k of cmds) this._draw_cmd(k.st, k.i0, k.n);
    this.cmds = [];
    this.nv = 0; this.ni = 0; this.i0 = 0;
  }
  _draw_cmd(c, i0, n) {
    const gl = this.gl;
    gl.useProgram(c.prog.p);
    const u = c.prog.u;
    gl.uniformMatrix3fv(u.u_proj, false, this.proj);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, c.tex);
    gl.bindSampler(0, c.mip ? this.smp_mip : null);
    if (u.TEXTURE) gl.uniform1i(u.TEXTURE, 0);
    if (c.prog.def) this._uniforms(c.prog, c.mat, c.ti);
    if (c.clip) {
      gl.enable(gl.SCISSOR_TEST);
      const z = this.pzoom, x0 = Math.max(0, Math.floor(c.clip.x * z)), x1 = Math.min(this.bw, Math.ceil((c.clip.x + c.clip.w) * z));
      const y0 = Math.max(0, Math.floor(c.clip.y * z)), y1 = Math.min(this.bh, Math.ceil((c.clip.y + c.clip.h) * z));
      const w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0);
      gl.scissor(x0, this.flip ? this.bh - y1 : y0, w, h);
    } else gl.disable(gl.SCISSOR_TEST);
    set_blend(gl, c.blend);
    gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, i0 * 4);
    this.stats.draws++;
  }
  // Запас места в vdata/idata (растёт удвоением, данные прохода сохраняются).
  _reserve(nv, ni) {
    if (nv * F > this.vdata.length) {
      let cap = this.vdata.length; while (cap < nv * F) cap *= 2;
      const a = new Float32Array(cap); a.set(this.vdata.subarray(0, this.nv * F)); this.vdata = a;
    }
    if (ni > this.idata.length) {
      let cap = this.idata.length; while (cap < ni) cap *= 2;
      const a = new Uint32Array(cap); a.set(this.idata.subarray(0, this.ni)); this.idata = a;
    }
  }
  _uniforms(pr, mat, ti) {
    const gl = this.gl, u = pr.u, d = pr.def;
    if (u.TIME) gl.uniform1f(u.TIME, this.time);
    if (u.SCREEN_PIXEL_SIZE) gl.uniform2f(u.SCREEN_PIXEL_SIZE, 1 / this.bw, 1 / this.bh);
    if (u.TEXTURE_PIXEL_SIZE) gl.uniform2f(u.TEXTURE_PIXEL_SIZE, 1 / (ti ? ti.w : 1), 1 / (ti ? ti.h : 1));
    let unit = 1;
    for (const name in d.samplers) {
      const loc = u[name];
      if (!loc) continue;
      const st = this.sampler_tex(mat ? mat.params.get(name) : null, d.samplers[name].mipmap);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, st.gl);
      gl.uniform1i(loc, unit++);
    }
    gl.activeTexture(gl.TEXTURE0);
    for (const name in d.uniforms) {
      const loc = u[name];
      if (!loc) continue;
      const [type, dv, arr] = d.uniforms[name];
      let v = mat && mat.params.has(name) ? mat.params.get(name) : dv;
      if (v == null) v = dv;
      set_uniform(gl, loc, type, v, arr);
    }
  }
  // Кусок геометрии с преобразованием m (глобальным) и множителем цвета mc.
  _emit(piece, m, mc, ti_tex) {
    const n = piece.n;
    if (!n) return;
    if (n > MAXV) return; // не бывает при наших командах
    this._reserve(this.nv + n, this.ni + piece.i.length);
    const v = piece.v, vd = this.vdata, base = this.nv;
    let o = base * F;
    for (let k = 0; k < v.length; k += F) {
      const x = v[k], y = v[k + 1];
      vd[o] = m.a * x + m.c * y + m.tx; vd[o + 1] = m.b * x + m.d * y + m.ty;
      vd[o + 2] = v[k + 2]; vd[o + 3] = v[k + 3]; vd[o + 4] = v[k + 4]; vd[o + 5] = v[k + 5];
      vd[o + 6] = v[k + 6] * mc[0]; vd[o + 7] = v[k + 7] * mc[1]; vd[o + 8] = v[k + 8] * mc[2]; vd[o + 9] = v[k + 9] * mc[3];
      o += F;
    }
    const id = this.idata, pi = piece.i;
    let q = this.ni;
    for (let k = 0; k < pi.length; k++) id[q++] = pi[k] + base;
    this.nv += n; this.ni = q;
  }

  // ------------------------------------------------------------------ геометрия узла
  // s — пикселей экрана на единицу узла (масштаб окна × масштаб узла, _draw_ents). Готовая геометрия пересобирается из
  // прежних команд (без _draw) при смене масштаба окна (px у линий/рамок) и, если у узла есть StyleBoxFlat, при смене s
  // больше чем на GEO_RESCALE (сглаживание рамки — 1 px экрана, render_geom.stylebox_piece; сессия 57).
  _geometry(item, s = 0) {
    const fresh = item._redraw || item._cmds_new || !item._rgeo;
    if (!fresh && item._rgeo_z === this.zoom && !(item._rgeo_sb && s > 0 && Math.abs(s / item._rgeo_s - 1) > GEO_RESCALE)) return item._rgeo;
    // _cmds_new — из SceneTree._draw_pass
    const cmds = !fresh ? item._rcmds : !item._redraw && item._cmds_new ? item._cmds_new : item._rebuild_cmds();
    item._cmds_new = null;
    item._rcmds = cmds; item._rgeo_z = this.zoom; item._rgeo_s = s; item._rgeo_sb = false;
    const px = 1 / (this.zoom || 1);
    const out = [];
    for (const c of cmds) {
      let p = null;
      switch (c.k) {
        case 'rect': p = G.rect_piece(c.r, c.c, c.filled, c.w, px); break;
        case 'circle': p = G.circle_piece(c.p, c.rad, c.c, c.filled, c.w, px); break;
        case 'line': p = G.polyline_piece(c.pts, c.c, c.w, px); break;
        case 'poly': p = G.poly_piece(c.pts, c.c, c.cs); break;
        case 'tex': { const ti = this.texinfo(c.t); p = G.tex_piece(c.t, ti, c.r, c.src || null, c.c, c.tile, c.transpose); break; }
        case 'sb': if (c.sb && c.sb.bg_color) {
          const cs = s * (c.xf ? Math.hypot(c.xf.a, c.xf.b) : 1);
          p = G.stylebox_piece(c.sb, c.r, cs > 1e-4 ? 1 / cs : 0); item._rgeo_sb = true;
        } break;
        case 'label': out.push({ text: c.spec, key: text_key(c.spec), xf: c.xf, clip: c.clip || null }); break;
        case 'text': { const spec = string_spec(c); out.push({ text: spec, key: text_key(spec), xf: c.xf, clip: null }); break; }
      }
      if (p && p.n) out.push(p.xform(c.xf));
    }
    item._rgeo = out;
    return out;
  }
  _text_tex(e, scale) {
    const q = Math.min(8, Math.max(0.25, Math.pow(2, Math.ceil(Math.log2(scale) * 4) / 4)));
    let t = this.text.get(e.key);
    if (t && (q > t.scale * 1.01 || q < t.scale * 0.6)) {
      const r = rasterize_text(e.text, q, this._tcv || (this._tcv = document.createElement('canvas'))); Perf.text();
      this._reupload(t.gl, r.canvas);
      Object.assign(t, { ox: r.ox, oy: r.oy, w: r.w, h: r.h, scale: q });
    } else if (!t) {
      const r = rasterize_text(e.text, q, this._tcv || (this._tcv = document.createElement('canvas'))); Perf.text();
      t = { gl: this._tex_from(r.canvas), ox: r.ox, oy: r.oy, w: r.w, h: r.h, scale: q, last: 0 };
      this.text.set(e.key, t);
    }
    t.last = this.frame;
    return t;
  }
  _gc() {
    if (this.frame % 120) return;
    for (const [k, t] of this.text) if (this.frame - t.last > 240) { this.gl.deleteTexture(t.gl); this.text.delete(k); }
  }

  // ------------------------------------------------------------------ обход дерева
  _collect_canvas(root_children, base_xf, list) {
    const ents = [];
    const ident = [1, 1, 1, 1];
    // tf — унаследованный texture_filter (0 = как у родителя; у корня холста — LINEAR, как в проекте Godot).
    const visit = (n, xf, mod, z, clip, mat, tf = TF_LINEAR) => {
      if (n instanceof CanvasLayer) { if (n._visible) list.push(n); return; }
      if (n instanceof SubViewport) { this.vps.push(n); return; }
      if (!(n instanceof CanvasItem)) {
        // Обычный Node: дети — верхний уровень холста.
        for (const c of n._all_children()) visit(c, base_xf, ident, 0, null, null);
        return;
      }
      const ntf = n.texture_filter || tf;
      if (!n._visible) return;
      let pxf = xf, pmod = mod, pz = z, pclip = clip;
      if (n.top_level) { pxf = base_xf; pmod = ident; pz = 0; pclip = null; }
      const gm = n._modulate;
      const m4 = [pmod[0] * gm.r, pmod[1] * gm.g, pmod[2] * gm.b, pmod[3] * gm.a];
      if (m4[3] < 0.007) return;
      const gx = mul(pxf, n.get_transform());
      const gz = Math.max(-4096, Math.min(4096, n.z_as_relative ? pz + n.z_index : n.z_index));
      const mt = n.use_parent_material && !n._material ? mat : n._material;
      let cclip = pclip;
      if (n instanceof Control && n.clip_contents) cclip = isect(pclip, aabb(gx, 0, 0, n._size.x, n._size.y));
      const ch = n._all_children();
      for (const c of ch) if (c instanceof CanvasItem && c.show_behind_parent) visit(c, gx, m4, gz, cclip, mt, ntf);
      const sm = n._self_modulate;
      ents.push({ n, xf: gx, mc: [m4[0] * sm.r, m4[1] * sm.g, m4[2] * sm.b, m4[3] * sm.a], z: gz, clip: cclip, mat: mt, o: ents.length,
        mip: ntf >= TF_NEAREST_MIPMAPS });
      for (const c of ch) if (!(c instanceof CanvasItem && c.show_behind_parent)) visit(c, gx, m4, gz, cclip, mt, ntf);
    };
    for (const c of root_children) visit(c, base_xf, ident, 0, null, null);
    ents.sort((a, b) => a.z - b.z || a.o - b.o);
    return ents;
  }
  _draw_ents(ents) {
    for (const e of ents) {
      const n = e.n;
      const geo = this._geometry(n, this.zoom * Math.max(Math.hypot(e.xf.a, e.xf.b), Math.hypot(e.xf.c, e.xf.d)));
      if (!geo.length) continue;
      const mat = e.mat;
      const sm = mat instanceof ShaderMaterial && mat.shader ? mat : null;
      const prog = sm ? this.prog_for(sm.shader) : this.def;
      const blend = mat instanceof CanvasItemMaterial ? mat.blend_mode : 0;
      for (const p of geo) {
        if (p.text) {
          const s = this.zoom * Math.max(Math.hypot(e.xf.a, e.xf.b), Math.hypot(e.xf.c, e.xf.d)) * (p.xf ? Math.hypot(p.xf.a, p.xf.b) : 1);
          const t = this._text_tex(p, s || 1);
          const q = text_quad(t, p.xf);
          let clip = e.clip;
          if (p.clip) clip = isect(clip, aabb(e.xf, p.clip.position.x, p.clip.position.y, p.clip.size.x, p.clip.size.y));
          this._state(prog, t.gl, { w: t.w * t.scale, h: t.h * t.scale }, sm, clip, blend);
          this._emit(q, e.xf, e.mc);
          continue;
        }
        const ti = this.texinfo(p.tex);
        this._state(prog, ti.gl, ti, sm, e.clip, blend, e.mip && this.mipped.has(ti.gl));
        this._emit(p, e.xf, e.mc);
      }
    }
  }
  // Канва: корневые дети + CanvasLayer (по layer, стабильно).
  _draw_tree(root_children, base_xf) {
    const layers = [];
    const ents0 = this._collect_canvas(root_children, base_xf, layers);
    const all = [{ layer: 0, o: -1, ents: ents0 }];
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const sub = [];
      const ents = this._collect_canvas(L._all_children(), mul(base_xf, L.get_layer_transform()), sub);
      all.push({ layer: L.layer, o: i, ents });
      for (const s of sub) layers.push(s); // вложенные слои
    }
    all.sort((a, b) => a.layer - b.layer || a.o - b.o);
    for (const c of all) this._draw_ents(c.ents);
    this.flush();
    this._submit();
    this.cur = null;
    this.gl.bindSampler(0, null); // блок 0 общий с Phaser: его текстуры — со своими фильтрами
  }

  // ------------------------------------------------------------------ кадр
  // fb — целевой фреймбуфер Phaser (null — экран), bw/bh — размер буфера в px, zoom — px на единицу.
  render(root, fb, bw, bh, zoom, clear) {
    const gl = this.gl;
    this.frame++;
    this.stats.draws = 0; this.stats.verts = 0;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    // 1) SubViewport (найденные на прошлом кадре — они рисуются раньше основного холста, как в Godot)
    for (const vp of this.vps_prev || []) this._render_vp(vp);
    this.vps = [];
    // 2) основной холст
    this.zoom = zoom;
    this._target(fb, bw, bh, zoom, true);
    if (clear) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(clear.r, clear.g, clear.b, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    this._draw_tree(root._all_children(), IDENT);
    this.vps_prev = this.vps;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
    this._gc();
  }
  // Кадр корня с учётом root.content_scale_mode: VIEWPORT (2) — дерево в своём FBO размером root.size (zoom 1),
  // затем blitFramebuffer с LINEAR на холст (как растяжение viewport-режима Godot); иначе — прямо в fb.
  render_root(root, fb, bw, bh, zoom, clear) {
    const gl = this.gl;
    if (root.content_scale_mode !== 2) {
      if (this._low) { gl.deleteFramebuffer(this._low.fbo); gl.deleteTexture(this._low.tex); this._low = null; }
      this.render(root, fb, bw, bh, zoom, clear);
      return;
    }
    const w = Math.max(1, Math.round(root.size.x)), h = Math.max(1, Math.round(root.size.y));
    let L = this._low;
    if (!L || L.w !== w || L.h !== h) {
      if (L) { gl.deleteFramebuffer(L.fbo); gl.deleteTexture(L.tex); }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      L = this._low = { fbo, tex, w, h };
    }
    this.render(root, L.fbo, w, h, 1, clear);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, L.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  }
  _target(fb, bw, bh, zoom, flip) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, bw, bh);
    this.bw = bw; this.bh = bh; this.pzoom = zoom; this.flip = flip;
    // единицы игры -> clip: x' = x*zoom*2/bw - 1; y' = ±(1 - y*zoom*2/bh)
    const sx = 2 * zoom / bw, sy = 2 * zoom / bh;
    this.proj = flip ? new Float32Array([sx, 0, 0, 0, -sy, 0, -1, 1, 1]) : new Float32Array([sx, 0, 0, 0, sy, 0, -1, -1, 1]);
  }
  _render_vp(vp) {
    if (!vp._inside || vp._freed) return;
    const mode = vp.render_target_update_mode;
    if (mode === UPDATE_DISABLED) return;
    if (mode === UPDATE_ONCE && vp._done) return;
    const gl = this.gl, w = vp.size.x, h = vp.size.y;
    let g = vp._gl;
    if (!g || g.w !== w || g.h !== h) {
      if (g) { gl.deleteFramebuffer(g.fbo); gl.deleteTexture(g.tex); }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      g = vp._gl = { fbo, tex, w, h, cleared: false };
      vp._render_free = () => { gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); vp._gl = null; };
    }
    const save = [this.zoom, this.bw, this.bh, this.pzoom, this.flip, this.proj];
    this.zoom = 1;
    this._target(g.fbo, w, h, 1, false);
    const cm = vp.render_target_clear_mode;
    if (cm !== CLEAR_MODE_NEVER && !(cm === CLEAR_MODE_ONCE && g.cleared)) {
      gl.disable(gl.SCISSOR_TEST);
      if (vp.transparent_bg) gl.clearColor(0, 0, 0, 0); else gl.clearColor(0.3, 0.3, 0.3, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      g.cleared = true;
    }
    const outer = this.vps;
    this.vps = [];
    this._draw_tree(vp._all_children(), IDENT);
    for (const v of this.vps) this._render_vp(v);
    this.vps = outer;
    vp._done = true;
    [this.zoom, this.bw, this.bh, this.pzoom, this.flip, this.proj] = save;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}

// ---------------------------------------------------------------------------------------------- помощники
const IDENT = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
const GEO_RESCALE = 0.12;
function mul(p, q) { // p * q (как Transform2D.mul)
  return { a: p.a * q.a + p.c * q.b, b: p.b * q.a + p.d * q.b, c: p.a * q.c + p.c * q.d, d: p.b * q.c + p.d * q.d,
    tx: p.a * q.tx + p.c * q.ty + p.tx, ty: p.b * q.tx + p.d * q.ty + p.ty };
}
function aabb(m, x, y, w, h) {
  const xs = [], ys = [];
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { xs.push(m.a * px + m.c * py + m.tx); ys.push(m.b * px + m.d * py + m.ty); }
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}
function isect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}
function clip_eq(a, b) { return a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h); }
function set_blend(gl, mode) {
  switch (mode) {
    case 1: gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); break;                       // add
    case 2: gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); break;          // sub
    case 3: gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); break; // mul
    default: gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);              // mix / premult_alpha
  }
}
function vec(v, n) {
  if (v == null) return new Array(n).fill(0);
  if (typeof v === 'number') return new Array(n).fill(v);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v).concat([0, 0, 0, 0]).slice(0, n);
  if ('r' in v) return [v.r, v.g, v.b, v.a == null ? 1 : v.a].slice(0, n);
  if ('position' in v && 'size' in v) return [v.position.x, v.position.y, v.size.x, v.size.y].slice(0, n);
  return [v.x || 0, v.y || 0, v.z || 0, v.w || 0].slice(0, n);
}
function set_uniform(gl, loc, type, v, arr) {
  if (arr) {
    const n = type === 'vec4' ? 4 : type === 'vec3' ? 3 : type === 'vec2' ? 2 : 1;
    const out = new Float32Array(arr * n);
    const list = v || [];
    for (let i = 0; i < Math.min(arr, list.length); i++) out.set(vec(list[i], n), i * n);
    if (type === 'float') gl.uniform1fv(loc, out); else if (n === 2) gl.uniform2fv(loc, out); else if (n === 3) gl.uniform3fv(loc, out);
    else if (type === 'int') gl.uniform1iv(loc, Int32Array.from(out)); else gl.uniform4fv(loc, out);
    return;
  }
  switch (type) {
    case 'float': gl.uniform1f(loc, +v || 0); break;
    case 'int': gl.uniform1i(loc, v | 0); break;
    case 'bool': gl.uniform1i(loc, v ? 1 : 0); break;
    case 'vec2': gl.uniform2fv(loc, vec(v, 2)); break;
    case 'vec3': gl.uniform3fv(loc, vec(v, 3)); break;
    case 'vec4': gl.uniform4fv(loc, vec(v, 4)); break;
    case 'ivec2': gl.uniform2iv(loc, vec(v, 2).map((x) => x | 0)); break;
  }
}
// draw_string -> spec для rasterize_text (выравнивание по ширине как у Godot TextServer).
function string_spec(c) {
  const font = c.font, size = c.size;
  let x = c.p.x;
  if (c.width > 0 && c.align) {
    const w = font.width(c.s, size);
    if (c.align === 1) x += (c.width - w) / 2; else if (c.align === 2) x += c.width - w;
  }
  const line = { s: c.s, x, y: c.p.y };
  if (c.only_outline) return { font, size, lines: [line], color: null, outline_size: c.ol, outline_color: c.c, only_outline: true };
  return { font, size, lines: [line], color: c.c };
}
function text_quad(t, xf) {
  const p = new G.Piece(null);
  const W = { r: 1, g: 1, b: 1, a: 1 };
  const x0 = t.ox, y0 = t.oy, x1 = t.ox + t.w, y1 = t.oy + t.h;
  const a = p.vert(x0, y0, 0, 0, 0, 0, W), b = p.vert(x1, y0, 1, 0, 1, 0, W), c = p.vert(x1, y1, 1, 1, 1, 1, W), d = p.vert(x0, y1, 0, 1, 0, 1, W);
  p.quad(a, b, c, d);
  return p.xform(xf);
}
