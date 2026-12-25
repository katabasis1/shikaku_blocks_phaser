// АВТОГЕН tools/gdshader2js.py из shaders/nest.gdshader — не править руками.
export default {
 "name": "nest",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform float cell;\nuniform float margin;       \nuniform float radius;       \nuniform float gap;         \nuniform float side;          \nuniform float px;            \nuniform float ring;          \nuniform float pulse;         \nuniform float halo_blur;    \nuniform float ring_in;       \nuniform float ring_out;      \nuniform float edge;          \nuniform vec2 shadow_offset;   \nuniform float shadow_blur;\nuniform float alarm;         \nuniform float alarm_pulse;   \nuniform vec4 alarm_color;   \nuniform vec4 alarm_glow;      \nuniform float alarm_shrink;  \nuniform float alarm_tube;  \nuniform float alarm_rim;     \nuniform float alarm_glow_w; \nuniform float alarm_edge;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * vec2(cell + 2.0 * margin) - vec2(margin);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tvec3 col = COLOR.rgb;\n\tfloat luma = dot(col, vec3(0.299, 0.587, 0.114));\n\tvec3 deep = clamp(mix(vec3(luma), col, 1.15), vec3(0.0), vec3(1.0));\n\tvec3 rich = mix(deep, deep * deep, 0.85);\n\tfloat s = (side - alarm_shrink * alarm) * cell;\n\tfloat inset = (cell * (1.0 - 2.0 * gap) - s) * 0.5;\n\tfloat rp = max(radius * cell - inset, s * 0.14);\n\tvec2 lo = vec2((cell - s) * 0.5);\n\tvec2 hi = lo + vec2(s);\n\tfloat d = sd_box(p, lo, hi, rp);\n\tvec4 o = vec4(col, 0.0);\n\tfloat d_drop = sd_box(p - vec2(0.0, 2.0) * px, lo, hi, rp);\n\to = over(o, darken(deep, 0.5), 0.2 * fill(d_drop, max(1.9 * 2.5 * px, aa)));\n\tfloat tw = alarm_tube * cell * alarm;\n\tif (alarm > 0.001) {\n\t\tfloat d_ring = d - tw;\n\t\tfloat rim_w = alarm_rim * px;\n\t\tfloat gw = alarm_glow_w * px * (1.0 + 0.4 * alarm_pulse);\n\t\tfloat a_glow = 1.0 - smoothstep(gw * 0.45, gw, d_ring - rim_w);\n\t\to = over(o, alarm_glow.rgb, 0.8 * (1.0 - 0.3 * alarm_pulse) * a_glow * alarm);\n\t\to = over(o, mix(vec3(1.0), alarm_glow.rgb, 0.08), fill(d_ring - rim_w, aa) * alarm);\n\t\tvec3 ac = alarm_color.rgb;\n\t\tfloat ur = clamp(1.0 - 2.0 * d / max(tw, 0.001), -1.0, 1.0);\n\t\tfloat nyr = box_normal(p, lo, hi, rp).y;\n\t\tfloat lr = clamp(0.55 * ur * nyr + 0.835 * sqrt(max(1.0 - ur * ur, 0.0)), 0.0, 1.0);\n\t\tvec3 a_dark = mix(ac, ac * ac, 0.45) * 0.93;\n\t\tvec3 a_mid = mix(ac, vec3(1.0), 0.2);\n\t\tvec3 red = lr < 0.8 ? mix(a_dark, a_mid, lr / 0.8) : mix(a_mid, mix(ac, vec3(1.0), 0.45), (lr - 0.8) / 0.2);\n\t\tred = mix(red, vec3(1.0), pow(lr, 24.0) * 0.3 * clamp(-nyr, 0.0, 1.0));\n\t\to = over(o, red, fill(d_ring, aa) * alarm);\n\t}\n\tif (ring > 0.001) {\n\t\tfloat h_near = fill(d - ring_out * px, max(1.9 * 2.5 * px, aa));\n\t\tfloat h_far = fill(d - ring_out * px, max(1.9 * halo_blur * (1.0 + 0.45 * pulse) * px, aa));\n\t\tfloat a_far = (1.0 - pow(1.0 - h_far, 3.0)) * (1.0 - 0.35 * pulse);\n\t\to = over(o, lighten(deep, 0.35), 0.75 * a_far * ring);\n\t\to = over(o, lighten(deep, 0.45), 0.85 * h_near * ring);\n\t\tfloat m_ring = fill(d - ring_out * px, aa) * (1.0 - fill(d - ring_in * px, aa));\n\t\tfloat ty = clamp((p.y - lo.y + ring_out * px) / (s + 2.0 * ring_out * px), 0.0, 1.0);\n\t\to = over(o, mix(vec3(1.0), lighten(deep, 0.9), smoothstep(0.6, 1.0, ty)), m_ring * ring);\n\t}\n\tfloat e = edge * px * mix(1.0, alarm_edge, alarm);\n\tfloat u = clamp(-d / e, 0.0, 1.0) * 2.0 - 1.0;\n\tfloat ny = sd_box(p + vec2(0.0, 0.5), lo, hi, rp) - sd_box(p - vec2(0.0, 0.5), lo, hi, rp);\n\tfloat nz = sqrt(max(1.0 - u * u, 0.0));\n\tfloat lam = clamp(0.55 * u * ny + 0.835 * nz, 0.0, 1.0);\n\tvec3 tube = lam < 0.65 ? mix(rich, deep, lam / 0.65) : mix(deep, lighten(deep, 0.35), (lam - 0.65) / 0.35);\n\tfloat spec = pow(lam, 14.0) * mix(0.25, 0.9, clamp(-ny, 0.0, 1.0));\n\ttube = mix(tube, vec3(1.0), spec);\n\tfloat outer = 1.0 - smoothstep(0.0, 1.2 * px, -d);\n\ttube = mix(tube, darken(rich, 0.12), outer * mix(0.2, 0.55, clamp(ny * 0.5 + 0.5, 0.0, 1.0)));\n\tfloat d_pad = d + e;\n\tfloat t = clamp((p.y - lo.y) / s, 0.0, 1.0);\n\tvec3 pad = mix(lighten(col, 0.8), lighten(col, 0.74), t);\n\tfloat d_sh = sd_box(p - shadow_offset * px, lo + vec2(e), hi - vec2(e), max(rp - e, 1.0));\n\tfloat a_sh = 0.7 * (1.0 - fill(d_sh, max(1.9 * shadow_blur * px, aa)));\n\tpad = mix(pad, mix(lighten(col, 0.45), rich, 0.25), a_sh);\n\tfloat d_up = sd_box(p + vec2(0.0, 2.5) * px, lo + vec2(e), hi - vec2(e), max(rp - e, 1.0));\n\tpad = mix(pad, vec3(1.0), 0.35 * (1.0 - fill(d_up, max(1.9 * 1.5 * px, aa))) * step(0.5, t));\n\tfloat seam = 1.0 - smoothstep(0.0, 1.4 * px, -d_pad);\n\tpad = mix(pad, darken(rich, 0.18), 0.5 * seam);\n\tvec3 nest = mix(tube, pad, fill(d_pad, aa));\n\to = over(o, nest, fill(d, aa));\n\tvec2 sc = lo - vec2(tw) + vec2((rp + tw) * 0.34 + mix(e, alarm_tube * cell, alarm) * 0.3);\n\tvec2 q = (p - sc) / (px * (1.0 + 0.35 * ring));\n\tfloat rays = max(exp(-abs(q.x) * 1.1) * (1.0 - smoothstep(0.0, 11.0, abs(q.y))),\n\t\t\texp(-abs(q.y) * 1.1) * (1.0 - smoothstep(0.0, 11.0, abs(q.x))));\n\tfloat star = clamp(max(rays, exp(-dot(q, q) * 0.07)), 0.0, 1.0);\n\to = over(o, vec3(1.0), star * mix(0.7, 0.95, ring));\n\tCOLOR = vec4(o.rgb, o.a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "cell": [
   "float",
   100.0,
   0
  ],
  "margin": [
   "float",
   48.0,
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
  "side": [
   "float",
   0.7,
   0
  ],
  "px": [
   "float",
   1.0,
   0
  ],
  "ring": [
   "float",
   0.0,
   0
  ],
  "pulse": [
   "float",
   0.0,
   0
  ],
  "halo_blur": [
   "float",
   11.0,
   0
  ],
  "ring_in": [
   "float",
   1.0,
   0
  ],
  "ring_out": [
   "float",
   5.5,
   0
  ],
  "edge": [
   "float",
   9.0,
   0
  ],
  "shadow_offset": [
   "vec2",
   [
    0.0,
    3.0
   ],
   0
  ],
  "shadow_blur": [
   "float",
   3.0,
   0
  ],
  "alarm": [
   "float",
   0.0,
   0
  ],
  "alarm_pulse": [
   "float",
   0.0,
   0
  ],
  "alarm_color": [
   "vec4",
   [
    1.0,
    0.294,
    0.243,
    1.0
   ],
   0
  ],
  "alarm_glow": [
   "vec4",
   [
    1.0,
    0.47,
    0.73,
    1.0
   ],
   0
  ],
  "alarm_shrink": [
   "float",
   0.1,
   0
  ],
  "alarm_tube": [
   "float",
   0.114,
   0
  ],
  "alarm_rim": [
   "float",
   2.0,
   0
  ],
  "alarm_glow_w": [
   "float",
   20.0,
   0
  ],
  "alarm_edge": [
   "float",
   0.65,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
