// АВТОГЕН tools/gdshader2js.py из shaders/soft_shadow.gdshader — не править руками.
export default {
 "name": "soft_shadow",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform vec2 shape_lo;\nuniform vec2 shape_hi;\nuniform float radius;                            \nuniform vec2 offset;                   \nuniform float blur;                               \nuniform vec4 shade;   \nuniform float strength;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size - offset;\n\tfloat d = sd_box(p, shape_lo, shape_hi, radius);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat m = fill(d, max(1.9 * blur, aa));\n\tCOLOR = vec4(shade.rgb, strength * m * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    132.0,
    140.0
   ],
   0
  ],
  "shape_lo": [
   "vec2",
   [
    18.0,
    18.0
   ],
   0
  ],
  "shape_hi": [
   "vec2",
   [
    114.0,
    114.0
   ],
   0
  ],
  "radius": [
   "float",
   48.0,
   0
  ],
  "offset": [
   "vec2",
   [
    0.0,
    4.3
   ],
   0
  ],
  "blur": [
   "float",
   3.8,
   0
  ],
  "shade": [
   "vec4",
   [
    0.204,
    0.086,
    0.561,
    1.0
   ],
   0
  ],
  "strength": [
   "float",
   0.38,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
