// Обёртка шейдеров Godot (canvas_item) для GLSL ES 3.00 — общая для render.js и tools/check_shaders.mjs.
// Атрибуты вершины: a_pos (единицы игры, уже в глобальных координатах), a_uv (UV Godot: 0..1 по прямоугольнику
// команды), a_tuv (координаты в текстуре/атласе), a_color (цвет команды * modulate, без премультипликации).
export const VERT_SRC = `#version 300 es
precision highp float;
in vec2 a_pos; in vec2 a_uv; in vec2 a_tuv; in vec4 a_color;
uniform mat3 u_proj;
out vec2 v_uv; out vec2 v_tuv; out vec4 v_color;
void main() {
  v_uv = a_uv; v_tuv = a_tuv; v_color = a_color;
  vec3 p = u_proj * vec3(a_pos, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
}`;

// Текстуры загружены с премультипликацией (нет тёмной каймы при фильтрации); шейдеры Godot ждут прямую альфу.
export const FRAG_PRELUDE = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv; in vec2 v_tuv; in vec4 v_color;
uniform sampler2D TEXTURE;
uniform vec2 TEXTURE_PIXEL_SIZE;
uniform float TIME;
uniform vec2 SCREEN_PIXEL_SIZE;
out vec4 _gd_frag;
#define FRAGCOORD gl_FragCoord
const float TAU = 6.28318530717958647692;
const float PI = 3.14159265358979323846;
const float E = 2.71828182845904523536;
vec4 _gd_color() { vec4 t = texture(TEXTURE, v_tuv); if (t.a > 0.0) t.rgb /= t.a; return v_color * t; }
void _gd_out(vec4 c) { float a = clamp(c.a, 0.0, 1.0); _gd_frag = vec4(clamp(c.rgb, 0.0, 1.0) * a, a); }
`;

// Обычное рисование (без материала): премультиплицированная текстура * цвет.
export const FRAG_DEFAULT = `#version 300 es
precision mediump float;
in vec2 v_uv; in vec2 v_tuv; in vec4 v_color;
uniform sampler2D TEXTURE;
out vec4 _gd_frag;
void main() { vec4 t = texture(TEXTURE, v_tuv); _gd_frag = t * vec4(v_color.rgb * v_color.a, v_color.a); }`;
