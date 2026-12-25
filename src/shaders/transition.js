// АВТОГЕН tools/gdshader2js.py из shaders/transition.gdshader — не править руками.
export default {
 "name": "transition",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec4 color;\nuniform vec2 rect_size;  \nuniform float cell;                     \nuniform float radius;                   \nuniform float spread;                    \nuniform float progress;                  \nuniform bool opening;                  \nfloat grow(float diag) {\n\tfloat w = clamp((progress - diag * spread) / max(1.0 - spread, 0.001), 0.0, 1.0);\n\tfloat k = opening ? 1.0 - w : w;\n\treturn k * k * (3.0 - 2.0 * k);\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tvec2 n = max(ceil(rect_size / cell), vec2(1.0));\n\tvec2 origin = (rect_size - n * cell) * 0.5;  \n\tvec2 q = p - origin;\n\tvec2 own = floor(q / cell);\n\tfloat r = radius * cell;\n\tfloat diag_max = max(n.x + n.y - 2.0, 1.0);\n\tfloat aa = max(fwidth(p.x), 0.5);\n\tvec2 home = clamp(own, vec2(0.0), n - 1.0);\n\tfloat m = grow((home.x + home.y) / diag_max) >= 1.0 ? 1.0 : 0.0;\n\tfor (int dy = -1; dy <= 1 && m < 1.0; dy++) {\n\t\tfor (int dx = -1; dx <= 1; dx++) {\n\t\t\tvec2 idx = clamp(own + vec2(float(dx), float(dy)), vec2(0.0), n - 1.0);\n\t\t\tfloat k = grow((idx.x + idx.y) / diag_max);\n\t\t\tif (k <= 0.0) {\n\t\t\t\tcontinue;\n\t\t\t}\n\t\t\tvec2 c = (idx + 0.5) * cell;\n\t\t\tfloat h = k * (0.5 * cell + r);\n\t\t\tfloat d = sd_box(q, c - vec2(h), c + vec2(h), min(r, h));\n\t\t\tm = max(m, clamp(0.5 - d / aa, 0.0, 1.0));\n\t\t}\n\t}\n\tCOLOR = vec4(color.rgb, color.a * m);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "color": [
   "vec4",
   [
    0.482,
    0.325,
    0.878,
    1.0
   ],
   0
  ],
  "rect_size": [
   "vec2",
   [
    720.0,
    1280.0
   ],
   0
  ],
  "cell": [
   "float",
   80.0,
   0
  ],
  "radius": [
   "float",
   0.24,
   0
  ],
  "spread": [
   "float",
   0.5,
   0
  ],
  "progress": [
   "float",
   0.0,
   0
  ],
  "opening": [
   "bool",
   false,
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
