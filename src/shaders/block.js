// АВТОГЕН tools/gdshader2js.py из shaders/block.gdshader — не править руками.
export default {
 "name": "block",
 "frag": "uniform vec2 rect_size;   \nuniform vec2 cells;\nuniform float margin;\nuniform float cell;\nuniform float radius;    \nuniform float gap;      \nuniform float depth;    \nuniform vec2 num_center;   \nuniform float seams;\nuniform float flash;\nuniform float smear;\nuniform float glow;\nuniform float glow_r;\nuniform float merge;\nuniform float merge_gap;\nuniform float merge_radius;\nuniform float crack;\nuniform vec2 shadow_offset;\nuniform float shadow_blur;\nuniform vec4 shadow_color;\nuniform float px;\nfloat sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 full = rect_size + vec2(2.0 * margin);\n\tvec2 p = UV * full - vec2(margin);\n\tvec3 col = COLOR.rgb;\n\tfloat k = cell;\n\tfloat g = mix(gap, merge_gap, merge) * k;\n\tfloat r = mix(radius, merge_radius, merge) * k;\n\tfloat dep = depth * k;\n\tfloat x0 = g;\n\tfloat y0 = g;\n\tfloat x1 = rect_size.x - g;\n\tfloat y1 = rect_size.y - g;\n\tfloat fy1 = y1 - dep;\n\tfloat fh = max(fy1 - y0, 1.0);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat d_face = sd_box(p, vec2(x0, y0), vec2(x1, fy1), r);\n\tfloat d_lip = sd_box(p, vec2(x0, y0 + dep), vec2(x1, y1), r);\n\tfloat ae = max(aa, smear);\n\tfloat m_face = fill(d_face, ae);\n\tfloat m_body = max(m_face, fill(d_lip, ae));\n\tfloat luma = dot(col, vec3(0.299, 0.587, 0.114));\n\tvec3 deep = clamp(mix(vec3(luma), col, 1.3), vec3(0.0), vec3(1.0));\n\tfloat lip_in = -d_lip;\n\tfloat tl = 1.0 - clamp(lip_in / max(dep, 1.0), 0.0, 1.0);\n\tvec3 c = mix(darken(deep, 0.2), darken(deep, 0.36), tl);\n\tvec2 n_lip = box_normal(p, vec2(x0, y0 + dep), vec2(x1, y1), r);\n\tfloat lip_w = smoothstep(0.3, 0.97, n_lip.y);\n\tfloat lip_hw = mix(0.004, 0.013, lip_w) * k;\n\tfloat lip_line = 1.0 - smoothstep(lip_hw - aa, lip_hw + aa, abs(lip_in - 0.022 * k));\n\tc = mix(c, lighten(deep, 0.45), 0.6 * lip_line * lip_w);\n\tfloat tf = clamp((p.y - y0) / fh, 0.0, 1.0);\n\tvec3 face = tf < 0.4 ? mix(lighten(deep, 0.18), deep, tf / 0.4) : mix(deep, darken(deep, 0.08), (tf - 0.4) / 0.6);\n\tfloat din = -d_face;\n\tfloat edge_sh = smoothstep(0.02 * k, 0.05 * k, din) * (1.0 - smoothstep(0.05 * k, 0.2 * k, din));\n\tface = mix(face, darken(deep, 0.16), 0.42 * edge_sh);\n\tfloat d_band = sd_box(p, vec2(x0 + 0.12 * k, fy1 - 0.24 * k), vec2(x1 - 0.12 * k, fy1 - 0.05 * k), 0.1 * k);\n\tface = mix(face, lighten(deep, 0.5), 0.46 * fill(d_band, 1.9 * 0.06 * k));\n\tfloat d_sheen = sd_box(p, vec2(x0 + 0.07 * k, y0 + 0.05 * k), vec2(x1 - 0.07 * k, y0 + fh * 0.48), r * 0.8);\n\tfloat sheen_a = 0.28 * clamp(1.0 - (p.y - y0) / (fh * 0.46), 0.0, 1.0);\n\tface = mix(face, vec3(1.0), fill(d_sheen, 1.9 * 0.07 * k) * sheen_a);\n\tface = mix(face, darken(deep, 0.3), 0.55 * (1.0 - smoothstep(0.0, 0.014 * k, din)));\n\tfloat rim = smoothstep(0.01 * k, 0.02 * k, din) * (1.0 - smoothstep(0.032 * k, 0.056 * k, din));\n\tfloat rim_a = mix(0.9, 0.6, smoothstep(y0 + 0.1 * k, fy1 - 0.05 * k, p.y));\n\tface = mix(face, lighten(deep, 0.72), rim * rim_a);\n\tfloat ins = 0.055 * k;\n\tfloat t = min(0.13 * k, fh * 0.26);\n\tfloat ri = max(1.0, r - ins);\n\tfloat s_c = max(1.9 * 0.012 * k, aa);\n\tfloat d_in = sd_box(p, vec2(x0 + ins, y0 + ins), vec2(x1 - ins, fy1 - ins), ri);\n\tfloat d_in_down = sd_box(p - vec2(0.0, t), vec2(x0 + ins, y0 + ins), vec2(x1 - ins, fy1 - ins), ri);\n\tfloat cres = fill(d_in, s_c) * (1.0 - fill(d_in_down, 1.9 * 0.03 * k));\n\tfloat y_a = y0 + ins + t;\n\tfloat y_b = y0 + fh * 0.45;\n\tfloat cres_a = p.y < y_a\n\t\t\t? mix(0.78, 0.5, clamp((p.y - y0) / max(y_a - y0, 1.0), 0.0, 1.0))\n\t\t\t: mix(0.5, 0.0, clamp((p.y - y_a) / max(y_b - y_a, 1.0), 0.0, 1.0));\n\tface = mix(face, vec3(1.0), cres * cres_a);\n\tvec2 n_face = box_normal(p, vec2(x0, y0), vec2(x1, fy1), r);\n\tfloat y_side = y0 + min(r, fh * 0.5);\n\tfloat hl_w = (1.0 - smoothstep(y_side - 0.06 * k, y_side + min(0.42 * k, fh * 0.3), p.y))\n\t\t\t* smoothstep(-0.2, 0.25, -n_face.y + 0.35)\n\t\t\t* mix(1.0, 0.8, smoothstep(x0 + r, x1 - r, p.x));\n\tfloat hl_hw = mix(0.002, 0.009, hl_w) * k;\n\tfloat hl = 1.0 - smoothstep(hl_hw - aa, hl_hw + aa, abs(din - 0.03 * k));\n\tface = mix(face, vec3(1.0), 0.92 * hl * hl_w);\n\tc = mix(c, face, m_face);\n\tfloat seam_k = clamp(seams, 0.0, 1.0) * (1.0 - merge);\n\tif (seam_k > 0.0) {\n\t\tfloat hw = max(0.01 * k, aa);\n\t\tfloat off = max(1.6, 0.016 * k);\n\t\tfloat drk = 0.0;\n\t\tfloat lit = 0.0;\n\t\tint nx = int(cells.x + 0.5);\n\t\tint ny = int(cells.y + 0.5);\n\t\tfor (int i = 1; i < nx; i++) {\n\t\t\tfloat sx = float(i) * k;\n\t\t\tvec2 lo = vec2(sx - hw, 0.24 * k);\n\t\t\tvec2 hi = vec2(sx + hw, rect_size.y - dep - 0.22 * k);\n\t\t\tdrk = max(drk, fill(sd_box(p, lo, hi, 0.0), aa));\n\t\t\tlit = max(lit, fill(sd_box(p - vec2(off, 0.0), lo, hi, 0.0), aa));\n\t\t}\n\t\tfor (int j = 1; j < ny; j++) {\n\t\t\tfloat sy = float(j) * k - dep * float(j) / cells.y;\n\t\t\tvec2 lo = vec2(0.24 * k, sy - hw);\n\t\t\tvec2 hi = vec2(rect_size.x - 0.24 * k, sy + hw);\n\t\t\tdrk = max(drk, fill(sd_box(p, lo, hi, 0.0), aa));\n\t\t\tlit = max(lit, fill(sd_box(p - vec2(0.0, off), lo, hi, 0.0), aa));\n\t\t}\n\t\tfloat hole = fill(length(p - num_center) - 0.34 * k, 1.9 * 0.03 * k);\n\t\tfloat keep = (1.0 - hole) * m_face * seam_k;\n\t\tc = mix(c, vec3(1.0), 0.16 * lit * keep);\n\t\tc = mix(c, darken(col, 0.35), 0.2 * drk * keep);\n\t}\n\tif (glow > 0.0) {\n\t\tfloat dn = length(p - num_center);\n\t\tfloat front = 1.0 - smoothstep(0.0, 0.35 * k, abs(dn - glow_r));\n\t\tfloat behind = 1.0 - smoothstep(glow_r - 0.15 * k, glow_r + 0.15 * k, dn);\n\t\tc = mix(c, lighten(col, 0.85), glow * max(front, 0.5 * behind) * m_face);\n\t}\n\tif (crack > 0.0) {\n\t\tvec2 dc = p - num_center;\n\t\tfloat far = max(max(length(num_center), length(num_center - vec2(rect_size.x, 0.0))),\n\t\t\t\tmax(length(num_center - vec2(0.0, rect_size.y)), length(num_center - rect_size)));\n\t\tfloat seed = 0.6 + cells.x * 0.9 + cells.y * 1.3;\n\t\tfloat groove = 0.0;\n\t\tfloat shine = 0.0;\n\t\tfor (int i = 0; i < 4; i++) {\n\t\t\tfloat fi = float(i);\n\t\t\tfloat h = fract(sin(fi * 12.9898 + seed * 78.233) * 43758.5453);\n\t\t\tfloat ang = seed + fi * 1.5708 + (h - 0.5) * 0.9;\n\t\t\tvec2 u = vec2(cos(ang), sin(ang));\n\t\t\tvec2 n = vec2(-u.y, u.x);\n\t\t\tfloat reach = crack * far * (0.6 + 0.4 * h);\n\t\t\tfloat along = dot(dc, u);\n\t\t\tfloat sg = max(along, 0.0) / (0.2 * k);\n\t\t\tfloat z0 = fract(sin((floor(sg) + fi * 7.0 + seed) * 12.9898) * 43758.5453) - 0.5;\n\t\t\tfloat z1 = fract(sin((floor(sg) + 1.0 + fi * 7.0 + seed) * 12.9898) * 43758.5453) - 0.5;\n\t\t\tfloat off = mix(z0, z1, fract(sg)) * 0.16 * k * clamp(along / (0.3 * k), 0.0, 1.0);\n\t\t\tfloat w = 0.026 * k * (1.0 - 0.6 * clamp(along / max(reach, 0.001), 0.0, 1.0)) + 0.5 * aa;\n\t\t\tfloat on = step(0.0, along) * (1.0 - smoothstep(reach - 0.06 * k, reach, along));\n\t\t\tfloat dist = abs(dot(dc, n) - off);\n\t\t\tgroove = max(groove, on * (1.0 - smoothstep(w - aa, w + aa, dist)));\n\t\t\tfloat dist_lit = abs(dot(dc - vec2(0.0, 0.03 * k), n) - off);\n\t\t\tshine = max(shine, on * (1.0 - smoothstep(w - aa, w + aa, dist_lit)));\n\t\t}\n\t\tc = mix(c, lighten(col, 0.55), 0.7 * max(shine - groove, 0.0) * m_face);\n\t\tc = mix(c, darken(col, 0.62), 0.9 * groove * m_face);\n\t}\n\tc = mix(c, vec3(1.0), flash);\n\tfloat d_all = sd_box(p - shadow_offset * px, vec2(x0, y0), vec2(x1, y1), r);\n\tfloat a_sh = shadow_color.a * fill(d_all, max(1.9 * shadow_blur * px, aa)) * COLOR.a;\n\tfloat a_body = m_body * COLOR.a;\n\tfloat a = a_body + a_sh * (1.0 - a_body);\n\tvec3 rgb = (c * a_body + shadow_color.rgb * a_sh * (1.0 - a_body)) / max(a, 0.0001);\n\tCOLOR = vec4(rgb, a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    200.0,
    100.0
   ],
   0
  ],
  "cells": [
   "vec2",
   [
    2.0,
    1.0
   ],
   0
  ],
  "margin": [
   "float",
   24.0,
   0
  ],
  "cell": [
   "float",
   100.0,
   0
  ],
  "radius": [
   "float",
   0.24,
   0
  ],
  "gap": [
   "float",
   0.045,
   0
  ],
  "depth": [
   "float",
   0.075,
   0
  ],
  "num_center": [
   "vec2",
   [
    100.0,
    45.5
   ],
   0
  ],
  "seams": [
   "float",
   1.0,
   0
  ],
  "flash": [
   "float",
   0.0,
   0
  ],
  "smear": [
   "float",
   0.0,
   0
  ],
  "glow": [
   "float",
   0.0,
   0
  ],
  "glow_r": [
   "float",
   0.0,
   0
  ],
  "merge": [
   "float",
   0.0,
   0
  ],
  "merge_gap": [
   "float",
   0.006,
   0
  ],
  "merge_radius": [
   "float",
   0.07,
   0
  ],
  "crack": [
   "float",
   0.0,
   0
  ],
  "shadow_offset": [
   "vec2",
   [
    0.0,
    7.0
   ],
   0
  ],
  "shadow_blur": [
   "float",
   7.0,
   0
  ],
  "shadow_color": [
   "vec4",
   [
    0.204,
    0.086,
    0.561,
    0.34
   ],
   0
  ],
  "px": [
   "float",
   1.0,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
