// АВТОГЕН tools/gdshader2js.py из shaders/win_wave.gdshader — не править руками.
export default {
 "name": "win_wave",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform float radius;\nuniform vec2 origin;\nuniform float front;\nuniform float band;\nuniform float trail;\nuniform float strength;\nuniform vec4 cells[81];\nuniform vec2 grid;\nuniform float cell;\nuniform float gap;\nuniform float depth;\nuniform float core;\nuniform float glow_w;\nuniform float glow_gain;\nuniform float rim;\nuniform float rim_gain;\nuniform float trail_fill;\nuniform float streak_in;\nuniform float streak_w;\nuniform float streak_gain;\nuniform float streak_trail;\nuniform vec4 wave_color;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tvec2 cp = clamp(floor(p / max(cell, 1.0)), vec2(0.0), max(grid - vec2(1.0), vec2(0.0)));\n\tint idx = int(cp.y * grid.x + cp.x);\n\tvec4 q = cells[clamp(idx, 0, 80)];\n\tvec2 lo = q.xy * cell + vec2(gap);\n\tvec2 hi = (q.xy + q.zw) * cell - vec2(gap);\n\tfloat d = min(sd_box(p, lo, hi - vec2(0.0, depth), radius), sd_box(p, lo + vec2(0.0, depth), hi, radius));\n\tvec2 n = box_normal(p, lo + vec2(0.0, depth), hi, radius);\n\tfloat none = 1.0 - step(0.5, grid.x);\n\td = mix(d, sd_box(p, vec2(0.0), rect_size, radius), none);\n\tn = mix(n, box_normal(p, vec2(0.0), rect_size, radius), none);\n\tfloat mask = fill(d, aa);\n\tfloat x = (length(p - origin) - front) / max(band, 1.0);\n\tfloat glow = exp(-8.0 * x * x / max(glow_w * glow_w, 0.0001));\n\tfloat hot = exp(-8.0 * x * x / max(core * core, 0.0001));\n\tfloat behind = 1.0 - smoothstep(-0.35, 0.0, x);\n\tfloat inside = max(-d, 0.0);\n\tfloat edge = exp(-inside / max(rim, 0.001));\n\tfloat crest = hot + glow * (glow_gain + 0.4 * edge);\n\tfloat bw = smoothstep(0.3, 0.97, n.y);\n\tfloat t = (inside - streak_in) / max(streak_w, 0.001);\n\tfloat streak = exp(-0.5 * t * t) * bw * max(exp(-2.0 * x * x), streak_trail * behind);\n\tfloat a = crest + trail * behind * (rim_gain * edge + trail_fill) + streak_gain * streak;\n\ta = strength * clamp(a, 0.0, 1.0) * mask;\n\tCOLOR = vec4(wave_color.rgb * COLOR.rgb, wave_color.a * a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    600.0,
    600.0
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
    300.0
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
   160.0,
   0
  ],
  "trail": [
   "float",
   0.3,
   0
  ],
  "strength": [
   "float",
   0.0,
   0
  ],
  "cells": [
   "vec4",
   null,
   81
  ],
  "grid": [
   "vec2",
   [
    0.0,
    0.0
   ],
   0
  ],
  "cell": [
   "float",
   100.0,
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
   0.06,
   0
  ],
  "glow_w": [
   "float",
   0.38,
   0
  ],
  "glow_gain": [
   "float",
   0.8,
   0
  ],
  "rim": [
   "float",
   13.0,
   0
  ],
  "rim_gain": [
   "float",
   1.0,
   0
  ],
  "trail_fill": [
   "float",
   0.05,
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
   0.6,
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
