// АВТОГЕН tools/gdshader2js.py из shaders/tex_shadow.gdshader — не править руками.
export default {
 "name": "tex_shadow",
 "frag": "uniform sampler2D src;\nuniform vec2 rect_size;\nuniform vec2 tex_lo;\nuniform vec2 tex_size;\nuniform vec2 offset;                   \nuniform float blur;                               \nuniform vec4 shade;   \nuniform float strength;\nuniform int reach;                                  \nuniform float step_k;                            \nuniform float lod_bias;                           \nfloat alpha_at(vec2 p, float lod) {\n\tvec2 uv = p / tex_size;\n\tif (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {\n\t\treturn 0.0;\n\t}\n\treturn textureLod(src, uv, lod).a;\n}\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tvec2 p = UV * rect_size - tex_lo - offset;\n\tvec2 ts = vec2(textureSize(src, 0));\n\tfloat lod = log2(max(ts.x / max(tex_size.x, 1.0), 1.0)) + lod_bias;\n\tfloat step_px = max(blur, 0.001) * step_k;\n\tfloat wk = step_k * step_k * 0.5;\n\tfloat a = 0.0;\n\tfloat wsum = 0.0;\n\tfor (int j = -reach; j <= reach; j++) {\n\t\tfor (int i = -reach; i <= reach; i++) {\n\t\t\tvec2 k = vec2(float(i), float(j));\n\t\t\tfloat w = exp(-dot(k, k) * wk);                \n\t\t\ta += alpha_at(p + k * step_px, lod) * w;\n\t\t\twsum += w;\n\t\t}\n\t}\n\tCOLOR = vec4(shade.rgb, strength * a / wsum * COLOR.a);\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    66.0,
    66.0
   ],
   0
  ],
  "tex_lo": [
   "vec2",
   [
    13.0,
    13.0
   ],
   0
  ],
  "tex_size": [
   "vec2",
   [
    42.0,
    42.0
   ],
   0
  ],
  "offset": [
   "vec2",
   [
    0.0,
    3.2
   ],
   0
  ],
  "blur": [
   "float",
   4.1,
   0
  ],
  "shade": [
   "vec4",
   [
    0.353,
    0.165,
    0.0,
    1.0
   ],
   0
  ],
  "strength": [
   "float",
   0.35,
   0
  ],
  "reach": [
   "int",
   3,
   0
  ],
  "step_k": [
   "float",
   0.75,
   0
  ],
  "lod_bias": [
   "float",
   0.0,
   0
  ]
 },
 "samplers": {
  "src": {
   "mipmap": true,
   "linear": true,
   "repeat": false
  }
 },
 "time": false,
 "modes": []
};
