// АВТОГЕН tools/gdshader2js.py из shaders/background.gdshader — не править руками.
export default {
 "name": "background",
 "frag": "uniform vec2 rect_size;\nuniform vec4 top_color;    \nuniform vec4 mid_color;    \nuniform vec4 bottom_color; \nuniform float light;                 \nuniform vec2 light_center;\nuniform float light_radius;              \nuniform vec4 vignette_color; \nuniform vec2 vignette_center;\nuniform float vignette_radius;           \nuniform float vignette_start;\nuniform bool use_baked;                 \nuniform sampler2D baked;\nuniform vec4 deep_color;   \nuniform vec4 cool_color;        \nuniform vec4 warm_color;   \nuniform vec2 swirl_center;    \nuniform float arms;                       \nuniform float wind;                       \nuniform float core;                     \nuniform float tint;                      \nuniform float groove;                    \nuniform float streak;                    \nuniform float streak_sharp;              \nuniform float fine;                      \nuniform float fine_arms;                  \nuniform float fine_wind;\nuniform float warp;                      \nuniform float spin_turns;                 \nuniform float speed;\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n\tif (use_baked) {\n\t\tCOLOR = vec4(texture(baked, UV).rgb, 1.0);\n\t} else {\n\t\tvec2 pos = UV * rect_size;\n\t\tfloat gy = clamp(UV.y, 0.0, 1.0);\n\t\tvec3 col = mix(mix(top_color.rgb, mid_color.rgb, clamp(gy * 2.0, 0.0, 1.0)), bottom_color.rgb,\n\t\t\t\tclamp(gy * 2.0 - 1.0, 0.0, 1.0));\n\t\tfloat ph = TAU * fract(mod(TIME, 3600.0) * speed / 3600.0);\n\t\tvec2 d = pos - swirl_center * rect_size;\n\t\td += warp * vec2(sin(d.y / 230.0 + ph * 4.0) + 0.5 * sin(d.x / 130.0 - ph * 7.0),\n\t\t\t\tcos(d.x / 210.0 - ph * 5.0) + 0.5 * cos(d.y / 150.0 + ph * 6.0));\n\t\tfloat r = max(length(d), 0.001);\n\t\tfloat th = atan(d.y, d.x);\n\t\tfloat lr = log(1.0 + r / core);\n\t\tfloat phi = arms * (th + ph * spin_turns) - wind * TAU * lr;\n\t\tfloat band = smoothstep(0.2, 0.8, 0.5 + 0.5 * cos(phi));\n\t\tfloat edge = pow(max(0.5 + 0.5 * cos(phi - 1.9), 0.0), streak_sharp);   \n\t\tfloat along = 0.5 + 0.5 * sin(3.0 * th + r / 110.0 + ph * 12.0);\n\t\tfloat phi2 = fine_arms * (th + ph * spin_turns) - fine_wind * TAU * lr + 1.3 * sin(phi);\n\t\tfloat thin = pow(max(0.5 + 0.5 * cos(phi2), 0.0), 16.0) * (0.5 + 0.5 * sin(5.0 * th - r / 90.0 - ph * 14.0));\n\t\tfloat fade = smoothstep(30.0, 180.0, r);   \n\t\tvec3 tone = mix(cool_color.rgb, warm_color.rgb, gy);\n\t\tcol = mix(col, tone, tint * band * fade);\n\t\tcol = mix(col, deep_color.rgb, groove * (1.0 - band) * fade);\n\t\tcol = mix(col, vec3(1.0), streak * edge * along * fade);\n\t\tcol = mix(col, vec3(1.0), fine * thin * fade);\n\t\tfloat ld = length(pos - light_center * rect_size) / (light_radius * max(rect_size.x, rect_size.y));\n\t\tcol = mix(col, vec3(1.0), light * (1.0 - clamp(ld, 0.0, 1.0)));\n\t\tfloat vr = length(pos - vignette_center * rect_size) / (vignette_radius * length(rect_size));\n\t\tfloat va = clamp((vr - vignette_start) / (1.0 - vignette_start), 0.0, 1.0);\n\t\tcol = mix(col, vignette_color.rgb, vignette_color.a * va);\n\t\tvec3 p3 = fract(vec3(pos.xyx) * 0.1031);\n\t\tp3 += dot(p3, p3.yzx + 33.33);\n\t\tcol += (fract((p3.x + p3.y) * p3.z) - 0.5) / 255.0;\n\t\tCOLOR = vec4(col, 1.0);\n\t}\n  _gd_out(COLOR);\n}\n",
 "uniforms": {
  "rect_size": [
   "vec2",
   [
    720.0,
    1280.0
   ],
   0
  ],
  "top_color": [
   "vec4",
   [
    0.290196,
    0.211765,
    0.878431,
    1.0
   ],
   0
  ],
  "mid_color": [
   "vec4",
   [
    0.415686,
    0.258824,
    0.894118,
    1.0
   ],
   0
  ],
  "bottom_color": [
   "vec4",
   [
    0.603922,
    0.298039,
    0.858824,
    1.0
   ],
   0
  ],
  "light": [
   "float",
   0.188235,
   0
  ],
  "light_center": [
   "vec2",
   [
    0.5,
    0.2
   ],
   0
  ],
  "light_radius": [
   "float",
   0.75,
   0
  ],
  "vignette_color": [
   "vec4",
   [
    0.078431,
    0.023529,
    0.27451,
    0.470588
   ],
   0
  ],
  "vignette_center": [
   "vec2",
   [
    0.5,
    0.45
   ],
   0
  ],
  "vignette_radius": [
   "float",
   0.62,
   0
  ],
  "vignette_start": [
   "float",
   0.6,
   0
  ],
  "use_baked": [
   "bool",
   false,
   0
  ],
  "deep_color": [
   "vec4",
   [
    0.203922,
    0.086275,
    0.560784,
    1.0
   ],
   0
  ],
  "cool_color": [
   "vec4",
   [
    0.501961,
    0.54902,
    1.0,
    1.0
   ],
   0
  ],
  "warm_color": [
   "vec4",
   [
    0.854902,
    0.360784,
    0.941176,
    1.0
   ],
   0
  ],
  "swirl_center": [
   "vec2",
   [
    0.5,
    0.45
   ],
   0
  ],
  "arms": [
   "float",
   3.0,
   0
  ],
  "wind": [
   "float",
   1.3,
   0
  ],
  "core": [
   "float",
   120.0,
   0
  ],
  "tint": [
   "float",
   0.3,
   0
  ],
  "groove": [
   "float",
   0.22,
   0
  ],
  "streak": [
   "float",
   0.38,
   0
  ],
  "streak_sharp": [
   "float",
   10.0,
   0
  ],
  "fine": [
   "float",
   0.18,
   0
  ],
  "fine_arms": [
   "float",
   7.0,
   0
  ],
  "fine_wind": [
   "float",
   2.3,
   0
  ],
  "warp": [
   "float",
   90.0,
   0
  ],
  "spin_turns": [
   "float",
   3.0,
   0
  ],
  "speed": [
   "float",
   8.0,
   0
  ]
 },
 "samplers": {
  "baked": {
   "mipmap": false,
   "linear": true,
   "repeat": false
  }
 },
 "time": true,
 "modes": []
};
