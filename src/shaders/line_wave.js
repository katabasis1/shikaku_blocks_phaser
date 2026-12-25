// АВТОГЕН tools/gdshader2js.py из shaders/line_wave.gdshader — не править руками.
export default {
 "name": "line_wave",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform float radius;\nuniform vec2 origin;\nuniform float front;\nuniform float band;\nuniform float trail;\nuniform float strength;\nuniform vec4 parts[16];\nuniform int part_count;\nuniform float gap;\nuniform float depth;\nuniform float core;\nuniform float glow_gain;\nuniform float across_min;\nuniform float soft_edge;\nuniform float rim;\nuniform float rim_gain;\nuniform float trail_fill;\nuniform float streak_in;\nuniform float streak_w;\nuniform float streak_gain;\nuniform float streak_trail;\nuniform vec4 wave_color;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat d = 100000.0;\n\tvec2 n = vec2(0.0, 1.0);\n\tfor (int i = 0; i < part_count; i++) {\n\t\tvec4 q = parts[i];\n\t\tvec2 lo = q.xy + vec2(gap);\n\t\tvec2 hi = q.xy + q.zw - vec2(gap);\n\t\tfloat di = min(sd_box(p, lo, hi - vec2(0.0, depth), radius), sd_box(p, lo + vec2(0.0, depth), hi, radius));\n\t\tvec2 ni = box_normal(p, lo + vec2(0.0, depth), hi, radius);\n\t\tfloat k = step(di, d);\n\t\tn = mix(n, ni, k);\n\t\td = min(d, di);\n\t}\n\tfloat none = step(float(part_count), 0.5);\n\td = mix(d, sd_box(p, vec2(0.0), rect_size, radius), none);\n\tn = mix(n, box_normal(p, vec2(0.0), rect_size, radius), none);\n\tfloat mask = fill(d, aa);\n\tfloat horiz = step(rect_size.y, rect_size.x);\n\tfloat s = mix(abs(p.y - origin.y), abs(p.x - origin.x), horiz);\n\tfloat x = (s - front) / max(band, 1.0);\n\tfloat glow = exp(-8.0 * x * x);\n\tfloat hot = exp(-8.0 * x * x / max(core * core, 0.0001));\n\tfloat behind = 1.0 - smoothstep(-0.35, 0.0, x);\n\tfloat inside = max(-d, 0.0);\n\tfloat edge = exp(-inside / max(rim, 0.001));\n\tfloat acr = mix(1.0, smoothstep(-0.2, 1.0, p.y / max(rect_size.y, 1.0)), horiz);\n\tfloat cut = mix(min(p.x, rect_size.x - p.x), min(p.y, rect_size.y - p.y), horiz);\n\tfloat crest = (hot + glow * (glow_gain + 0.4 * edge)) * mix(across_min, 1.0, acr) * smoothstep(0.0, soft_edge, cut);\n\tfloat bw = smoothstep(0.3, 0.97, n.y);\n\tfloat t = (inside - streak_in) / max(streak_w, 0.001);\n\tfloat streak = exp(-0.5 * t * t) * bw * max(exp(-2.0 * x * x), streak_trail * behind);\n\tfloat a = crest + trail * behind * (rim_gain * edge + trail_fill * acr * acr) + streak_gain * streak;\n\ta = strength * clamp(a, 0.0, 1.0) * mask;\n\tCOLOR = vec4(wave_color.rgb * COLOR.rgb, wave_color.a * a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    600.0,
    100.0
   ],
   0
  ],
  "radius": [
   "float",
   24.0,
   0
  ],
  "origin": [
   "vec2",
   [
    300.0,
    50.0
   ],
   0
  ],
  "front": [
   "float",
   0.0,
   0
  ],
  "band": [
   "float",
   120.0,
   0
  ],
  "trail": [
   "float",
   0.35,
   0
  ],
  "strength": [
   "float",
   0.0,
   0
  ],
  "parts": [
   "vec4",
   null,
   16
  ],
  "part_count": [
   "int",
   0,
   0
  ],
  "gap": [
   "float",
   4.5,
   0
  ],
  "depth": [
   "float",
   7.5,
   0
  ],
  "core": [
   "float",
   0.55,
   0
  ],
  "glow_gain": [
   "float",
   0.6,
   0
  ],
  "across_min": [
   "float",
   0.75,
   0
  ],
  "soft_edge": [
   "float",
   22.0,
   0
  ],
  "rim": [
   "float",
   13.0,
   0
  ],
  "rim_gain": [
   "float",
   1.8,
   0
  ],
  "trail_fill": [
   "float",
   0.35,
   0
  ],
  "streak_in": [
   "float",
   3.0,
   0
  ],
  "streak_w": [
   "float",
   2.4,
   0
  ],
  "streak_gain": [
   "float",
   1.0,
   0
  ],
  "streak_trail": [
   "float",
   0.9,
   0
  ],
  "wave_color": [
   "vec4",
   [
    1.0,
    1.0,
    1.0,
    1.0
   ],
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
