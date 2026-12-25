// АВТОГЕН tools/gdshader2js.py из shaders/check.gdshader — не править руками.
export default {
 "name": "check",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform vec2 pt_a;\nuniform vec2 pt_b;\nuniform vec2 pt_c;\nuniform float stroke;        \nuniform float outline;        \nuniform vec2 shadow_offset;\nuniform float shadow_blur;    \nuniform float shadow_gain;   \nuniform float shade_from;     \nuniform float shade_to;       \nuniform float shade_alpha;\nuniform float shade_tint;    \nuniform vec4 fill_color;\nuniform vec4 shade_color;   \nuniform vec4 tint_color;  \nuniform vec4 outline_color;\nuniform vec4 shadow_color;\nvec2 seg_vec(vec2 p, vec2 a0, vec2 b0) {\n\tvec2 pa = p - a0;\n\tvec2 ba = b0 - a0;\n\tfloat h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);\n\treturn pa - ba * h;\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tvec2 v1 = seg_vec(p, pt_a, pt_b);\n\tvec2 v2 = seg_vec(p, pt_b, pt_c);\n\tfloat d1 = length(v1);\n\tfloat d2 = length(v2);\n\tvec2 v = mix(v1, v2, step(d2, d1));\n\tfloat d = min(d1, d2);\n\tfloat hw = stroke * 0.5;\n\tfloat ho = hw + outline * 0.5;\n\tvec2 q = p - shadow_offset;\n\tfloat ds = min(length(seg_vec(q, pt_a, pt_b)), length(seg_vec(q, pt_b, pt_c))) - ho;\n\tfloat sd = max(ds, 0.0) / max(shadow_blur, 0.0001);\n\tfloat a_sh = min(shadow_color.a * shadow_gain, 1.0) * exp(-0.5 * sd * sd);\n\tvec4 col = vec4(shadow_color.rgb, a_sh);\n\tcol = over(col, outline_color.rgb, outline_color.a * fill(d - ho, aa));\n\tfloat w = smoothstep(shade_from, shade_to, v.y / max(hw, 0.0001));\n\tvec3 sc = mix(shade_color.rgb, tint_color.rgb, shade_tint);\n\tvec3 fc = mix(fill_color.rgb, sc, w * shade_alpha);\n\tcol = over(col, fc, fill_color.a * fill(d - hw, aa));\n\tCOLOR = vec4(col.rgb * COLOR.rgb, col.a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    100.0,
    100.0
   ],
   0
  ],
  "pt_a": [
   "vec2",
   [
    29.5,
    50.0
   ],
   0
  ],
  "pt_b": [
   "vec2",
   [
    42.0,
    64.0
   ],
   0
  ],
  "pt_c": [
   "vec2",
   [
    69.5,
    33.0
   ],
   0
  ],
  "stroke": [
   "float",
   15.5,
   0
  ],
  "outline": [
   "float",
   9.0,
   0
  ],
  "shadow_offset": [
   "vec2",
   [
    4.0,
    6.5
   ],
   0
  ],
  "shadow_blur": [
   "float",
   2.0,
   0
  ],
  "shadow_gain": [
   "float",
   0.85,
   0
  ],
  "shade_from": [
   "float",
   0.0,
   0
  ],
  "shade_to": [
   "float",
   0.7,
   0
  ],
  "shade_alpha": [
   "float",
   1.0,
   0
  ],
  "shade_tint": [
   "float",
   0.27,
   0
  ],
  "fill_color": [
   "vec4",
   [
    1.0,
    1.0,
    1.0,
    1.0
   ],
   0
  ],
  "shade_color": [
   "vec4",
   [
    0.55,
    0.48,
    0.86,
    1.0
   ],
   0
  ],
  "tint_color": [
   "vec4",
   [
    0.18,
    0.784,
    0.969,
    1.0
   ],
   0
  ],
  "outline_color": [
   "vec4",
   [
    0.55,
    0.16,
    0.13,
    1.0
   ],
   0
  ],
  "shadow_color": [
   "vec4",
   [
    0.4,
    0.12,
    0.1,
    0.47
   ],
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
