// АВТОГЕН tools/gdshader2js.py из shaders/ghost.gdshader — не править руками.
export default {
 "name": "ghost",
 "frag": "float sd_box(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 q = abs(p - c) - b + vec2(rr);\n\treturn length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;\n}\nvec2 box_normal(vec2 p, vec2 lo, vec2 hi, float r) {\n\tvec2 c = (lo + hi) * 0.5;\n\tvec2 b = max((hi - lo) * 0.5, vec2(0.0));\n\tfloat rr = min(r, min(b.x, b.y));\n\tvec2 inner = max(b - vec2(rr), vec2(0.0));\n\tvec2 q = p - c;\n\tvec2 d = q - clamp(q, -inner, inner);\n\treturn d / max(length(d), 0.0001);\n}\nfloat fill(float d, float s) {\n\treturn 1.0 - smoothstep(-s, s, d);\n}\nvec3 lighten(vec3 c, float t) {\n\treturn mix(c, vec3(1.0), t);\n}\nvec3 darken(vec3 c, float t) {\n\treturn mix(c, vec3(0.0), t);\n}\nvec4 over(vec4 dst, vec3 rgb, float a) {\n\tfloat oa = a + dst.a * (1.0 - a);\n\tvec3 oc = (rgb * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);\n\treturn vec4(oc, oa);\n}\nuniform vec2 rect_size;   \nuniform float margin;                     \nuniform float cell;\nuniform float radius;\nuniform float gap;\nuniform float px;                         \nuniform float bad;\nuniform float body_alpha;\nuniform float body_alpha_bad;\nuniform float body_grad;\nuniform float top_light;\nuniform float top_white;\nuniform float top_fall;\nuniform float inner_alpha;\nuniform float inner_alpha_bad;\nuniform float inner_fall;\nuniform float inner_top;                  \nuniform float frame_px;                   \nuniform float frame_inset;                \nuniform float frame_alpha;\nuniform float frame_alpha_bad;\nuniform float glow_alpha;\nuniform float glow_sigma;                 \nuniform float glow_light;\nuniform vec4 glow_bad;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * (rect_size + vec2(2.0 * margin)) - vec2(margin);\n\tfloat aa = max(fwidth(p.x), 0.0001) * 0.7;\n\tfloat g = gap * cell;\n\tfloat r = radius * cell;\n\tvec2 lo = vec2(g);\n\tvec2 hi = rect_size - vec2(g);\n\tfloat d = sd_box(p, lo, hi, r);\n\tfloat m_body = fill(d, aa);\n\tfloat din = -d / px;                         \n\tvec2 n = box_normal(p, lo, hi, r);\n\tvec3 c = COLOR.rgb;\n\tfloat fw = frame_inset + frame_px;\n\tfloat t = clamp((p.y - lo.y) / max(hi.y - lo.y, 1.0), 0.0, 1.0);\n\tfloat a_body = mix(body_alpha, body_alpha_bad, bad) * mix(1.0, body_grad, t);\n\tfloat w_top = exp(-max((p.y - lo.y) / px - fw, 0.0) / top_fall);\n\tfloat w_in = exp(-max(din - fw, 0.0) / inner_fall);\n\ta_body += mix(inner_alpha, inner_alpha_bad, bad) * w_in * mix(1.0, inner_top, smoothstep(0.2, 0.9, -n.y));\n\tvec3 c_hi = lighten(min(c * (1.0 + top_light), vec3(1.0)), top_white);\n\tvec3 cb = mix(c, c_hi, max(w_top, w_in));\n\tvec4 o = vec4(cb, clamp(a_body, 0.0, 1.0) * m_body);\n\tfloat m_frame = fill(d + frame_inset * px, aa) * (1.0 - fill(d + fw * px, aa));\n\to = over(o, vec3(1.0), mix(frame_alpha, frame_alpha_bad, bad) * m_frame);\n\tfloat dout = max(d, 0.0) / px / glow_sigma;\n\tfloat a_glow = glow_alpha * exp(-0.5 * dout * dout) * (1.0 - m_body);\n\tvec3 gc = mix(lighten(c, glow_light), glow_bad.rgb, bad);\n\tvec4 res = over(vec4(gc, a_glow), o.rgb, o.a);\n\tCOLOR = vec4(res.rgb, res.a * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    200.0,
    100.0
   ],
   0
  ],
  "margin": [
   "float",
   0.0,
   0
  ],
  "cell": [
   "float",
   100.0,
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
  "px": [
   "float",
   1.0,
   0
  ],
  "bad": [
   "float",
   0.0,
   0
  ],
  "body_alpha": [
   "float",
   0.6,
   0
  ],
  "body_alpha_bad": [
   "float",
   0.46,
   0
  ],
  "body_grad": [
   "float",
   1.18,
   0
  ],
  "top_light": [
   "float",
   0.2,
   0
  ],
  "top_white": [
   "float",
   0.1,
   0
  ],
  "top_fall": [
   "float",
   10.0,
   0
  ],
  "inner_alpha": [
   "float",
   0.18,
   0
  ],
  "inner_alpha_bad": [
   "float",
   0.05,
   0
  ],
  "inner_fall": [
   "float",
   6.5,
   0
  ],
  "inner_top": [
   "float",
   0.4,
   0
  ],
  "frame_px": [
   "float",
   4.4,
   0
  ],
  "frame_inset": [
   "float",
   0.8,
   0
  ],
  "frame_alpha": [
   "float",
   1.0,
   0
  ],
  "frame_alpha_bad": [
   "float",
   0.6,
   0
  ],
  "glow_alpha": [
   "float",
   0.9,
   0
  ],
  "glow_sigma": [
   "float",
   9.0,
   0
  ],
  "glow_light": [
   "float",
   0.2,
   0
  ],
  "glow_bad": [
   "vec4",
   [
    1.0,
    0.463,
    0.565,
    1.0
   ],
   0
  ]
 },
 "samplers": {},
 "time": false,
 "modes": []
};
