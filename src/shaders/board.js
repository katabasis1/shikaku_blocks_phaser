// АВТОГЕН tools/gdshader2js.py из shaders/board.gdshader — не править руками.
export default {
 "name": "board",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 frame_size;   \nuniform vec2 grid;               \nuniform float cell;\nuniform float px;                           \nuniform float margin;                      \nuniform float pad;                         \nuniform float rim;                         \nuniform float lip;                         \nuniform float radius;                      \nuniform float gap;                        \nuniform float appear;\nuniform float appear_step;\nuniform vec4 shadow_color;\nuniform vec2 shadow_offset;\nuniform float shadow_blur;\nuniform vec4 lip_top;\nuniform vec4 lip_bottom;\nuniform vec4 face_top;\nuniform vec4 face_bottom;\nuniform vec4 tray_top;\nuniform vec4 tray_bottom;\nuniform vec4 tray_shadow;\nuniform vec2 tray_shadow_offset;\nuniform float tray_shadow_blur;\nuniform float tray_edge;                    \nuniform float tray_edge_alpha;\nuniform vec4 well_top;\nuniform vec4 well_bottom;\nuniform vec4 well_shadow;\nuniform vec2 well_shadow_offset;\nuniform float well_shadow_blur;\nfloat back_out(float t) {\n\tfloat c1 = 1.70158;\n\tfloat u = t - 1.0;\n\treturn 1.0 + (c1 + 1.0) * u * u * u + c1 * u * u;\n}\nfloat inner_sh(float d_shifted, float blur) {\n\treturn 1.0 - fill(d_shifted, max(1.9 * blur, 0.0001));\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tfloat m = margin * px;\n\tfloat pd = pad * px;\n\tfloat rm = rim * px;\n\tfloat lp = lip * px;\n\tvec2 size = grid * cell;\n\tvec2 p = UV * frame_size - vec2(m + pd);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat g = gap * cell;\n\tfloat rw = radius * cell;                     \n\tfloat rt = rw + (pd - rm) + g;                \n\tfloat rb = rt + rm;                           \n\tvec2 lo = vec2(-pd);\n\tvec2 hi = size + vec2(pd);\n\tfloat full_h = hi.y + lp - lo.y;              \n\tfloat t = clamp((p.y - lo.y) / full_h, 0.0, 1.0);\n\tfloat d_lip = sd_box(p, lo + vec2(0.0, lp), hi + vec2(0.0, lp), rb);\n\tfloat d_lip_sh = sd_box(p - shadow_offset * px, lo + vec2(0.0, lp), hi + vec2(0.0, lp), rb);\n\tvec4 o = vec4(shadow_color.rgb, shadow_color.a * fill(d_lip_sh, max(1.9 * shadow_blur * px, aa)));\n\tvec3 lip_c = mix(lip_top.rgb, lip_bottom.rgb, clamp((t - 0.6) / 0.4, 0.0, 1.0));\n\to = over(o, lip_c, fill(d_lip, aa));\n\tfloat d_face = sd_box(p, lo, hi, rb);\n\tfloat m_face = fill(d_face, aa);\n\tvec3 face_c = mix(face_top.rgb, face_bottom.rgb, t);\n\tface_c = mix(face_c, lip_top.rgb, 0.45 * (1.0 - smoothstep(0.0, 2.2 * px, -d_face)));\n\tfloat top_line = smoothstep(1.0 * px, 2.5 * px, -d_face) * (1.0 - smoothstep(3.5 * px, 6.0 * px, -d_face));\n\tface_c = mix(face_c, vec3(1.0), top_line * (1.0 - smoothstep(0.0, 0.3, t)));\n\to = over(o, face_c, m_face);\n\tvec2 tlo = lo + vec2(rm);\n\tvec2 thi = hi - vec2(rm);\n\tfloat d_tray = sd_box(p, tlo, thi, rt);\n\tfloat m_tray = fill(d_tray, aa);\n\tfloat bevel = (1.0 - smoothstep(0.0, rm * 0.45, d_tray)) * (1.0 - m_tray);\n\to = over(o, lip_top.rgb, 0.28 * bevel * m_face);\n\to = over(o, mix(tray_top.rgb, tray_bottom.rgb, t), m_tray);\n\tfloat d_tray_sh = sd_box(p - tray_shadow_offset * px, tlo, thi, rt);\n\to = over(o, tray_shadow.rgb, tray_shadow.a * m_tray * inner_sh(d_tray_sh, tray_shadow_blur * px));\n\tfloat d_edge = sd_box(p - vec2(0.0, tray_edge * px), tlo, thi, rt);\n\to = over(o, vec3(1.0), tray_edge_alpha * fill(d_edge, aa) * (1.0 - m_tray));\n\tvec2 idx = floor(p / cell);\n\tif (idx.x >= 0.0 && idx.y >= 0.0 && idx.x < grid.x && idx.y < grid.y) {\n\t\tvec2 q = p - idx * cell;\n\t\tvec2 ctr = vec2(cell * 0.5);\n\t\tfloat u = clamp((appear - appear_step * (idx.x + idx.y)) / 0.35, 0.0, 1.0);\n\t\tfloat k = max(mix(0.3, 1.0, back_out(u)), 0.01);\n\t\tfloat vis = clamp(u * 2.5, 0.0, 1.0);\n\t\tvec2 qs = (q - ctr) / k + ctr;\n\t\tfloat d_well = sd_box(qs, vec2(g), vec2(cell - g), rw) * k;\n\t\tfloat m_well = fill(d_well, aa) * vis;\n\t\tfloat tw = clamp((qs.y - g) / (cell - 2.0 * g), 0.0, 1.0);\n\t\tfloat d_well_sh = sd_box(qs - well_shadow_offset * px / k, vec2(g), vec2(cell - g), rw) * k;\n\t\to = over(o, well_shadow.rgb, 0.55 * well_shadow.a * vis * fill(d_well_sh, max(1.9 * well_shadow_blur * px, aa)) * (1.0 - m_well));\n\t\tvec3 wc = mix(mix(well_bottom.rgb, vec3(1.0), 0.25), well_top.rgb, smoothstep(0.0, 1.0, tw));\n\t\tfloat din = -d_well;\n\t\tfloat rim_hi = smoothstep(0.5 * aa, 0.012 * cell, din) * (1.0 - smoothstep(0.03 * cell, 0.075 * cell, din));\n\t\twc = mix(wc, vec3(1.0), 0.75 * rim_hi * (1.0 - smoothstep(0.15, 0.6, tw)));\n\t\tfloat rim_lo = 1.0 - smoothstep(0.02 * cell, 0.1 * cell, din);\n\t\twc = mix(wc, well_shadow.rgb, 0.32 * rim_lo * smoothstep(0.45, 1.0, tw));\n\t\twc = mix(wc, well_shadow.rgb, 0.3 * (1.0 - smoothstep(0.0, 0.018 * cell, din)));\n\t\to = over(o, wc, m_well);\n\t}\n\tCOLOR = vec4(o.rgb, o.a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "frame_size": [
   "vec2",
   [
    1000.0,
    1000.0
   ],
   0
  ],
  "grid": [
   "vec2",
   [
    6.0,
    6.0
   ],
   0
  ],
  "cell": [
   "float",
   100.0,
   0
  ],
  "px": [
   "float",
   1.0,
   0
  ],
  "margin": [
   "float",
   72.0,
   0
  ],
  "pad": [
   "float",
   26.0,
   0
  ],
  "rim": [
   "float",
   15.0,
   0
  ],
  "lip": [
   "float",
   12.0,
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
  "appear": [
   "float",
   100.0,
   0
  ],
  "appear_step": [
   "float",
   0.03,
   0
  ],
  "shadow_color": [
   "vec4",
   [
    0.133,
    0.055,
    0.431,
    0.5
   ],
   0
  ],
  "shadow_offset": [
   "vec2",
   [
    0.0,
    16.0
   ],
   0
  ],
  "shadow_blur": [
   "float",
   22.0,
   0
  ],
  "lip_top": [
   "vec4",
   [
    0.718,
    0.635,
    0.965,
    1.0
   ],
   0
  ],
  "lip_bottom": [
   "vec4",
   [
    0.616,
    0.518,
    0.933,
    1.0
   ],
   0
  ],
  "face_top": [
   "vec4",
   [
    1.0,
    1.0,
    1.0,
    1.0
   ],
   0
  ],
  "face_bottom": [
   "vec4",
   [
    0.929,
    0.902,
    1.0,
    1.0
   ],
   0
  ],
  "tray_top": [
   "vec4",
   [
    0.722,
    0.647,
    0.965,
    1.0
   ],
   0
  ],
  "tray_bottom": [
   "vec4",
   [
    0.776,
    0.714,
    0.976,
    1.0
   ],
   0
  ],
  "tray_shadow": [
   "vec4",
   [
    0.29,
    0.184,
    0.722,
    0.62
   ],
   0
  ],
  "tray_shadow_offset": [
   "vec2",
   [
    0.0,
    7.0
   ],
   0
  ],
  "tray_shadow_blur": [
   "float",
   8.0,
   0
  ],
  "tray_edge": [
   "float",
   2.0,
   0
  ],
  "tray_edge_alpha": [
   "float",
   0.9,
   0
  ],
  "well_top": [
   "vec4",
   [
    0.867,
    0.827,
    0.992,
    1.0
   ],
   0
  ],
  "well_bottom": [
   "vec4",
   [
    0.914,
    0.886,
    1.0,
    1.0
   ],
   0
  ],
  "well_shadow": [
   "vec4",
   [
    0.478,
    0.369,
    0.878,
    0.5
   ],
   0
  ],
  "well_shadow_offset": [
   "vec2",
   [
    0.0,
    3.5
   ],
   0
  ],
  "well_shadow_blur": [
   "float",
   3.0,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
