// АВТОГЕН tools/gdshader2js.py из shaders/card.gdshader — не править руками.
export default {
 "name": "card",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform vec2 face_lo;\nuniform vec2 face_hi;\nuniform float radius;\nuniform float lip;\nuniform vec4 face_top;\nuniform vec4 face_bottom;      \nuniform vec4 lip_color;         \nuniform vec4 lip_shade;      \nuniform float head;\nuniform vec4 head_top;         \nuniform vec4 head_bottom;      \nuniform vec4 head_line;      \nuniform float line;\nuniform float gloss;\nuniform vec4 shadow_color;  \nuniform vec2 shadow_offset;\nuniform float shadow_blur;                                             \nuniform float rim_width;\nuniform float rim_alpha;\nuniform float crest_alpha;\nuniform float groove_alpha;\nuniform float groove_fall;\nuniform float groove_flat;       \nuniform float edge_width;\nuniform float edge_alpha;\nuniform float edge_crest;\nuniform float lip_rim_alpha;\nuniform float sheen;            \nuniform float spec_inset;       \nuniform float spec_width;        \nuniform float spec_alpha;\nuniform float head_edge;         \nuniform float head_under;       \nuniform float line_dark;         \nuniform float head_shadow;       \nuniform float head_shadow_fall;  \nfloat contour_line(float din, float inset, float hw, float aa) {\n\treturn 1.0 - smoothstep(hw - aa, hw + aa, abs(din - inset));\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tvec2 lo = face_lo;\n\tvec2 hi = face_hi;\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tvec2 down = vec2(0.0, lip);\n\tfloat d_face = sd_box(p, lo, hi, radius);\n\tfloat d_lip = sd_box(p, lo + down, hi + down, radius);\n\tfloat m_face = fill(d_face, aa);\n\tfloat m_lip = fill(d_lip, aa);\n\tfloat m_body = max(m_face, m_lip);\n\tfloat din = -d_face;\n\tvec2 n = box_normal(p, lo, hi, radius);\n\tfloat lip_in = -d_lip;\n\tfloat tl = clamp(lip_in / max(lip, 1.0), 0.0, 1.0);\n\tvec3 lc = mix(lip_color.rgb, lip_shade.rgb, tl * (1.7 - 0.7 * tl));\n\tvec2 n_lip = box_normal(p, lo + down, hi + down, radius);\n\tfloat lw = smoothstep(0.3, 0.97, n_lip.y);\n\tlc = mix(lc, lighten(lip_color.rgb, 0.5), lip_rim_alpha * lw * contour_line(lip_in, 2.0, mix(0.3, 1.0, lw), aa));\n\tfloat t = clamp((p.y - lo.y) / max(hi.y + lip - lo.y, 1.0), 0.0, 1.0);\n\tvec3 face = mix(face_top.rgb, face_bottom.rgb, t);\n\tfloat wb = smoothstep(0.3, 0.97, n.y);\n\tfloat ws = smoothstep(0.2, 0.9, abs(n.x));\n\tfloat wt = head > 0.5 ? 0.0 : smoothstep(0.2, 0.9, -n.y);\n\tfloat w_rim = max(max(ws, wb), wt);\n\tfloat rw = mix(rim_width, edge_width, wb);\n\tfloat band = clamp(1.0 - din / rw, 0.0, 1.0);\n\tface = mix(face, mix(lip_color.rgb, lip_shade.rgb, wb), mix(rim_alpha, edge_alpha, wb) * band * w_rim);\n\tface = mix(face, vec3(1.0), mix(crest_alpha, edge_crest, wb) * w_rim * contour_line(din, rw + 0.6, 0.8, aa));\n\tfloat groove = smoothstep(rw + 0.5, rw + 2.5, din) * exp(-max(din - rw - 2.5 - groove_flat, 0.0) / groove_fall);\n\tface = mix(face, lip_color.rgb, groove_alpha * groove * max(ws, wt) * (1.0 - wb));\n\tif (head > 0.5) {\n\t\tfloat y = p.y - lo.y;\n\t\tfloat k = head;\n\t\tvec3 hc = mix(head_top.rgb, head_bottom.rgb, clamp(y / k, 0.0, 1.0));\n\t\tfloat d_sheen = sd_box(p, lo + vec2(0.08 * k, 0.06 * k), vec2(hi.x - 0.08 * k, lo.y + 0.5 * k), radius * 0.8);\n\t\tfloat sheen_a = sheen * clamp(1.0 - y / (0.65 * k), 0.0, 1.0);\n\t\thc = mix(hc, vec3(1.0), fill(d_sheen, 1.9 * 0.06 * k) * sheen_a * gloss);\n\t\thc = mix(hc, head_line.rgb, head_under * smoothstep(0.55 * k, k, y));\n\t\thc = mix(hc, vec3(1.0), head_edge * (1.0 - smoothstep(0.0, mix(1.5, 3.5, abs(n.x)), din)));\n\t\tfloat y_side = min(radius, 0.5 * k);\n\t\tfloat sw = (1.0 - smoothstep(y_side - 6.0, y_side + 0.3 * k, y))\n\t\t\t\t* smoothstep(-0.2, 0.25, 0.35 - n.y)\n\t\t\t\t* mix(1.0, 0.75, smoothstep(lo.x + radius, hi.x - radius, p.x));\n\t\tfloat sd = (din - spec_inset) / mix(1.2, spec_width, sw);\n\t\thc = mix(hc, vec3(1.0), spec_alpha * gloss * sw * exp(-sd * sd));\n\t\tfloat in_head = 1.0 - smoothstep(-aa, aa, y - k);\n\t\tfloat in_line = (1.0 - smoothstep(-aa, aa, y - k - line)) * (1.0 - in_head);\n\t\tface = mix(face, hc, in_head);\n\t\tface = mix(face, darken(head_line.rgb, line_dark), in_line);\n\t\tfloat dy = y - k - line;\n\t\tface = mix(face, head_line.rgb, head_shadow * smoothstep(-aa, aa, dy) * exp(-max(dy, 0.0) / head_shadow_fall));\n\t}\n\tvec3 c = mix(lc, face, m_face);\n\tfloat d_sh = sd_box(p - shadow_offset, lo + down, hi + down, radius);\n\tfloat a_sh = shadow_color.a * fill(d_sh, max(1.9 * shadow_blur, aa));\n\tfloat a = m_body + a_sh * (1.0 - m_body);\n\tvec3 rgb = (c * m_body + shadow_color.rgb * a_sh * (1.0 - m_body)) / max(a, 0.0001);\n\tCOLOR = vec4(rgb, a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    704.0,
    634.0
   ],
   0
  ],
  "face_lo": [
   "vec2",
   [
    96.0,
    96.0
   ],
   0
  ],
  "face_hi": [
   "vec2",
   [
    608.0,
    524.0
   ],
   0
  ],
  "radius": [
   "float",
   46.0,
   0
  ],
  "lip": [
   "float",
   14.0,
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
    0.925,
    0.902,
    1.0,
    1.0
   ],
   0
  ],
  "lip_color": [
   "vec4",
   [
    0.769,
    0.69,
    1.0,
    1.0
   ],
   0
  ],
  "lip_shade": [
   "vec4",
   [
    0.604,
    0.502,
    0.949,
    1.0
   ],
   0
  ],
  "head": [
   "float",
   104.0,
   0
  ],
  "head_top": [
   "vec4",
   [
    1.0,
    0.761,
    0.278,
    1.0
   ],
   0
  ],
  "head_bottom": [
   "vec4",
   [
    1.0,
    0.482,
    0.227,
    1.0
   ],
   0
  ],
  "head_line": [
   "vec4",
   [
    0.878,
    0.376,
    0.165,
    1.0
   ],
   0
  ],
  "line": [
   "float",
   5.0,
   0
  ],
  "gloss": [
   "float",
   1.0,
   0
  ],
  "shadow_color": [
   "vec4",
   [
    0.118,
    0.043,
    0.361,
    0.55
   ],
   0
  ],
  "shadow_offset": [
   "vec2",
   [
    0.0,
    18.0
   ],
   0
  ],
  "shadow_blur": [
   "float",
   26.0,
   0
  ],
  "rim_width": [
   "float",
   7.0,
   0
  ],
  "rim_alpha": [
   "float",
   0.7,
   0
  ],
  "crest_alpha": [
   "float",
   0.4,
   0
  ],
  "groove_alpha": [
   "float",
   0.46,
   0
  ],
  "groove_fall": [
   "float",
   4.5,
   0
  ],
  "groove_flat": [
   "float",
   2.5,
   0
  ],
  "edge_width": [
   "float",
   2.6,
   0
  ],
  "edge_alpha": [
   "float",
   0.6,
   0
  ],
  "edge_crest": [
   "float",
   0.4,
   0
  ],
  "lip_rim_alpha": [
   "float",
   0.3,
   0
  ],
  "sheen": [
   "float",
   0.42,
   0
  ],
  "spec_inset": [
   "float",
   14.0,
   0
  ],
  "spec_width": [
   "float",
   6.0,
   0
  ],
  "spec_alpha": [
   "float",
   0.95,
   0
  ],
  "head_edge": [
   "float",
   0.3,
   0
  ],
  "head_under": [
   "float",
   0.35,
   0
  ],
  "line_dark": [
   "float",
   0.1,
   0
  ],
  "head_shadow": [
   "float",
   0.5,
   0
  ],
  "head_shadow_fall": [
   "float",
   5.5,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
