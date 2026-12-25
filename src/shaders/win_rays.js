// АВТОГЕН tools/gdshader2js.py из shaders/win_rays.gdshader — не править руками.
export default {
 "name": "win_rays",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;\nuniform vec2 center;\nuniform float rays;\nuniform float radius;\nuniform float ray_alpha;\nuniform vec4 ray_color;     \nuniform float ray_core;                                         \nuniform float ray_soft;                                         \nuniform float ray_alt;                                           \nuniform float turn;                                           \nuniform float spin;                                           \nuniform vec2 glow_radius;                         \nuniform float glow_corner;\nuniform float glow_blur;\nuniform vec4 glow_color;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size;\n\tvec2 d = p - center;\n\tfloat r = length(d);\n\tfloat k = (atan(d.y, d.x) - turn - TIME * spin) * rays / TAU + 0.25;\n\tfloat u = abs(fract(k) - 0.5);\n\tfloat weight = mix(1.0, ray_alt, mod(floor(k), 2.0));\n\tfloat w = 1.5 * rays / (TAU * max(r, 1.0));\n\tfloat in_ray = 1.0 - smoothstep(ray_core - w, ray_core + ray_soft + w, u);\n\tfloat fade = clamp((radius - r) / (0.85 * radius), 0.0, 1.0);\n\tfloat a_ray = ray_alpha * weight * in_ray * fade;\n\tfloat gd = glow_corner < 0.0\n\t\t\t? (length(d / glow_radius) - 1.0) * min(glow_radius.x, glow_radius.y)\n\t\t\t: sd_box(p, center - glow_radius, center + glow_radius, glow_corner);\n\tfloat a_glow = glow_color.a * (1.0 - smoothstep(-2.0 * glow_blur, 2.0 * glow_blur, gd));\n\tfloat a = a_glow + a_ray * (1.0 - a_glow);\n\tvec3 rgb = (glow_color.rgb * a_glow + ray_color.rgb * a_ray * (1.0 - a_glow)) / max(a, 0.0001);\n\tCOLOR = vec4(rgb, a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    720.0,
    1280.0
   ],
   0
  ],
  "center": [
   "vec2",
   [
    360.0,
    405.0
   ],
   0
  ],
  "rays": [
   "float",
   20.0,
   0
  ],
  "radius": [
   "float",
   600.0,
   0
  ],
  "ray_alpha": [
   "float",
   0.9,
   0
  ],
  "ray_color": [
   "vec4",
   [
    1.0,
    0.843,
    1.0,
    1.0
   ],
   0
  ],
  "ray_core": [
   "float",
   0.06,
   0
  ],
  "ray_soft": [
   "float",
   0.26,
   0
  ],
  "ray_alt": [
   "float",
   0.6,
   0
  ],
  "turn": [
   "float",
   0.1047,
   0
  ],
  "spin": [
   "float",
   0.1047,
   0
  ],
  "glow_radius": [
   "vec2",
   [
    332.0,
    338.0
   ],
   0
  ],
  "glow_corner": [
   "float",
   250.0,
   0
  ],
  "glow_blur": [
   "float",
   28.0,
   0
  ],
  "glow_color": [
   "vec4",
   [
    1.0,
    0.78,
    1.0,
    0.92
   ],
   0
  ]
 },
 "samplers": {},
 "time": true,
 "modes": []
};
