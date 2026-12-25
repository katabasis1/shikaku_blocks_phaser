// АВТОГЕН tools/gdshader2js.py из shaders/shelf.gdshader — не править руками.
export default {
 "name": "shelf",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 shelf_size;           \nuniform float outer;                               \nuniform vec4 well0;   \nuniform vec4 well1;\nuniform vec4 well2;\nuniform vec3 well_empty;                    \nuniform float well_radius;\nuniform vec4 body_top;\nuniform vec4 body_bottom;\nuniform vec4 shade;   \nuniform float lip;\nuniform vec4 lip_color;\nuniform vec2 drop_offset;\nuniform float drop_blur;\nuniform float drop_alpha;\nuniform float rim_width;\nuniform vec4 rim_color;\nuniform float rim_alpha;\nuniform float groove_alpha;                      \nuniform float spec_inset;                          \nuniform float spec_width;                          \nuniform float spec_alpha;\nuniform float edge;\nuniform float edge_alpha;\nuniform float well_tint;\nuniform float well_tint_empty;\nuniform vec2 well_shadow_offset;\nuniform float well_shadow_blur;\nuniform float well_shadow_alpha;\nuniform float well_rim_inset;                      \nuniform float well_rim_width;                      \nuniform float well_rim_alpha;\nuniform float dash_inset;                        \nuniform float dash_width;\nuniform float dash_period;                       \nuniform float dash_fill;                         \nuniform float dash_alpha;\nfloat inset_sh(vec2 p_sh, vec2 lo, vec2 hi, float r, float blur) {\n\treturn 1.0 - fill(sd_box(p_sh, lo, hi, r), max(1.9 * blur, 0.0001));\n}\nfloat contour_line(float din, float inset, float hw, float aa) {\n\treturn 1.0 - smoothstep(hw - aa, hw + aa, abs(din - inset));\n}\nvec4 draw_well(vec4 o, vec2 p, vec4 w, float is_empty, float aa) {\n\tvec2 lo = w.xy;\n\tvec2 hi = w.xy + w.zw;\n\tfloat d = sd_box(p, lo, hi, well_radius);\n\tfloat m = fill(d, aa);\n\to = over(o, shade.rgb, m * mix(well_tint, well_tint_empty, is_empty));\n\tfloat sh = inset_sh(p - well_shadow_offset, lo, hi, well_radius, well_shadow_blur);\n\to = over(o, shade.rgb, well_shadow_alpha * m * sh);\n\tvec2 n = box_normal(p, lo, hi, well_radius);\n\tfloat rw = smoothstep(0.3, 0.97, n.y);\n\tfloat rim = contour_line(-d, well_rim_inset, mix(0.3, well_rim_width, rw), aa);\n\to = over(o, rim_color.rgb, well_rim_alpha * rim * rw * m);\n\tif (is_empty > 0.5) {\n\t\tfloat di = sd_box(p, lo + vec2(dash_inset), hi - vec2(dash_inset), well_radius - dash_inset);\n\t\tfloat line = 1.0 - smoothstep(dash_width * 0.5 - aa, dash_width * 0.5 + aa, abs(di + dash_width * 0.5));\n\t\tvec2 q = p - lo;\n\t\tfloat f = fract((q.x + q.y) / dash_period + dash_fill * 0.5);\n\t\tfloat k = aa / dash_period;\n\t\tfloat dash = smoothstep(0.0, k * 2.0, f) * (1.0 - smoothstep(dash_fill - k * 2.0, dash_fill, f));\n\t\to = over(o, vec3(1.0), dash_alpha * line * dash);\n\t}\n\treturn o;\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * (shelf_size + vec2(2.0 * outer)) - vec2(outer);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat inset = min(well0.x, well0.y);\n\tfloat rb = well_radius + inset;\n\tvec2 lo = vec2(0.0);\n\tvec2 hi = shelf_size;\n\tfloat d = sd_box(p, lo, hi, rb);\n\tfloat m = fill(d, aa);\n\tfloat m_lip = fill(sd_box(p - vec2(0.0, lip), lo, hi, rb), aa);\n\tfloat drop = fill(sd_box(p - drop_offset, lo, hi, rb), 1.9 * drop_blur);\n\tvec4 o = vec4(shade.rgb, drop_alpha * drop * (1.0 - max(m, m_lip)));\n\to = over(o, lip_color.rgb, lip_color.a * m_lip * (1.0 - m));\n\tfloat t = clamp(p.y / shelf_size.y, 0.0, 1.0);\n\tvec4 bc = mix(body_top, body_bottom, t);\n\to = over(o, bc.rgb, bc.a * m);\n\tfloat din = -d;\n\tvec2 n = box_normal(p, lo, hi, rb);\n\tfloat lit = mix(0.5, 1.0, smoothstep(-0.2, 0.9, -n.y));\n\tfloat rim = 1.0 - smoothstep(0.0, rim_width, din);\n\to = over(o, rim_color.rgb, rim_alpha * rim * lit * m);\n\to = over(o, shade.rgb, groove_alpha * contour_line(din, rim_width, 0.8, aa) * m);\n\tfloat y_side = min(rb, shelf_size.y * 0.5);\n\tfloat sw = (1.0 - smoothstep(y_side - 10.0, y_side + min(rb * 0.5, shelf_size.y * 0.2), p.y))\n\t\t\t* smoothstep(-0.2, 0.25, 0.35 - n.y)\n\t\t\t* mix(1.0, 0.8, smoothstep(rb, shelf_size.x - rb, p.x));\n\tfloat spec = contour_line(din, spec_inset, mix(0.3, spec_width, sw), aa);\n\to = over(o, lighten(rim_color.rgb, 0.4), spec_alpha * spec * sw * m);\n\tfloat d_up = sd_box(p + vec2(0.0, edge), lo, hi, rb);\n\to = over(o, rim_color.rgb, edge_alpha * m * (1.0 - fill(d_up, aa)));\n\to = draw_well(o, p, well0, well_empty.x, aa);\n\to = draw_well(o, p, well1, well_empty.y, aa);\n\to = draw_well(o, p, well2, well_empty.z, aa);\n\tCOLOR = vec4(o.rgb, o.a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "shelf_size": [
   "vec2",
   [
    696.0,
    256.0
   ],
   0
  ],
  "outer": [
   "float",
   0.0,
   0
  ],
  "well0": [
   "vec4",
   [
    12.0,
    12.0,
    216.0,
    232.0
   ],
   0
  ],
  "well1": [
   "vec4",
   [
    240.0,
    12.0,
    216.0,
    232.0
   ],
   0
  ],
  "well2": [
   "vec4",
   [
    468.0,
    12.0,
    216.0,
    232.0
   ],
   0
  ],
  "well_empty": [
   "vec3",
   [
    0.0,
    0.0,
    0.0
   ],
   0
  ],
  "well_radius": [
   "float",
   30.0,
   0
  ],
  "body_top": [
   "vec4",
   [
    0.227,
    0.11,
    0.549,
    0.7
   ],
   0
  ],
  "body_bottom": [
   "vec4",
   [
    0.275,
    0.133,
    0.635,
    0.66
   ],
   0
  ],
  "shade": [
   "vec4",
   [
    0.055,
    0.016,
    0.235,
    1.0
   ],
   0
  ],
  "lip": [
   "float",
   9.0,
   0
  ],
  "lip_color": [
   "vec4",
   [
    0.2,
    0.09,
    0.5,
    0.76
   ],
   0
  ],
  "drop_offset": [
   "vec2",
   [
    0.0,
    11.0
   ],
   0
  ],
  "drop_blur": [
   "float",
   7.0,
   0
  ],
  "drop_alpha": [
   "float",
   0.55,
   0
  ],
  "rim_width": [
   "float",
   10.0,
   0
  ],
  "rim_color": [
   "vec4",
   [
    0.72,
    0.56,
    1.0,
    1.0
   ],
   0
  ],
  "rim_alpha": [
   "float",
   0.4,
   0
  ],
  "groove_alpha": [
   "float",
   0.16,
   0
  ],
  "spec_inset": [
   "float",
   2.5,
   0
  ],
  "spec_width": [
   "float",
   2.4,
   0
  ],
  "spec_alpha": [
   "float",
   0.72,
   0
  ],
  "edge": [
   "float",
   2.5,
   0
  ],
  "edge_alpha": [
   "float",
   0.28,
   0
  ],
  "well_tint": [
   "float",
   0.04,
   0
  ],
  "well_tint_empty": [
   "float",
   0.03,
   0
  ],
  "well_shadow_offset": [
   "vec2",
   [
    0.0,
    6.0
   ],
   0
  ],
  "well_shadow_blur": [
   "float",
   5.0,
   0
  ],
  "well_shadow_alpha": [
   "float",
   0.42,
   0
  ],
  "well_rim_inset": [
   "float",
   2.2,
   0
  ],
  "well_rim_width": [
   "float",
   1.3,
   0
  ],
  "well_rim_alpha": [
   "float",
   0.55,
   0
  ],
  "dash_inset": [
   "float",
   10.0,
   0
  ],
  "dash_width": [
   "float",
   3.0,
   0
  ],
  "dash_period": [
   "float",
   22.0,
   0
  ],
  "dash_fill": [
   "float",
   0.58,
   0
  ],
  "dash_alpha": [
   "float",
   0.22,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
