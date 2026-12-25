// АВТОГЕН tools/gdshader2js.py из shaders/pill.gdshader — не править руками.
export default {
 "name": "pill",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform vec4 fill_color;   \nuniform vec4 shade;          \nuniform float shade_strength;    \nuniform float shade_depth;       \nuniform float side_strength;      \nuniform float side_depth;         \nuniform vec4 rim_color;        \nuniform float rim_alpha;         \nuniform float rim_bottom;         \nuniform float rim_width;          \nuniform float floor_light;       \nuniform float floor_depth;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tvec2 lo = vec2(0.5);\n\tvec2 hi = rect_size - vec2(0.5);\n\tfloat r = (hi.y - lo.y) * 0.5;\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat d = sd_box(p, lo, hi, r);\n\tfloat body = fill(d, aa);\n\tfloat din = max(-d, 0.0);\n\tvec2 n = box_normal(p, lo, hi, r);\n\tfloat wt = smoothstep(0.0, 1.0, -n.y);\n\tfloat ws = 1.0 - smoothstep(0.0, 0.6, n.y);\n\tfloat depth = mix(side_depth, shade_depth, wt);\n\tfloat ramp = pow(clamp(1.0 - din / depth, 0.0, 1.0), 1.3);\n\tvec4 c = over(fill_color, shade.rgb, shade_strength * mix(side_strength, 1.0, wt) * ws * ramp);\n\tfloat wb = smoothstep(0.2, 0.9, n.y);\n\tc = over(c, vec3(1.0), floor_light * wb * (1.0 - smoothstep(0.0, floor_depth, din)));\n\tfloat wr = smoothstep(0.2, 0.75, n.y) * mix(rim_bottom, 1.0, 1.0 - smoothstep(0.75, 1.0, n.y));\n\tfloat line = 1.0 - smoothstep(rim_width - aa, rim_width + aa, abs(din - 0.6));\n\tc = over(c, rim_color.rgb, rim_alpha * wr * line);\n\tCOLOR = vec4(c.rgb, c.a * body * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    320.0,
    52.0
   ],
   0
  ],
  "fill_color": [
   "vec4",
   [
    0.094,
    0.031,
    0.376,
    0.275
   ],
   0
  ],
  "shade": [
   "vec4",
   [
    0.063,
    0.016,
    0.275,
    1.0
   ],
   0
  ],
  "shade_strength": [
   "float",
   0.45,
   0
  ],
  "shade_depth": [
   "float",
   12.0,
   0
  ],
  "side_strength": [
   "float",
   0.5,
   0
  ],
  "side_depth": [
   "float",
   4.0,
   0
  ],
  "rim_color": [
   "vec4",
   [
    0.878,
    0.831,
    1.0,
    1.0
   ],
   0
  ],
  "rim_alpha": [
   "float",
   0.85,
   0
  ],
  "rim_bottom": [
   "float",
   0.7,
   0
  ],
  "rim_width": [
   "float",
   0.7,
   0
  ],
  "floor_light": [
   "float",
   0.08,
   0
  ],
  "floor_depth": [
   "float",
   6.0,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
