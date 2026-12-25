#!/usr/bin/env python3
"""Генерирует src/res_index.js — реестр res:// для load()/preload():
сцены и .tres из src/scenes_data, шейдеры из src/shaders (res://shaders/<имя>.gdshader), шрифты, иконки
(кадры атласа public/assets/icons.json -> res://assets/icons/<имя>.png).
Скрипты .gd регистрирует каждый модуль сам (register_script) — их импортирует src/scripts_index.js.
Запуск: python3 tools/gen_res_index.py  (из корня порта; build.mjs зовёт его перед сборкой)."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SD = os.path.join(ROOT, 'src', 'scenes_data')
SH = os.path.join(ROOT, 'src', 'shaders')
ICONS = os.path.join(ROOT, 'public', 'assets', 'icons.json')


def main():
    scenes = sorted(f[:-3] for f in os.listdir(SD) if f.endswith('.js'))
    shaders = sorted(f[:-3] for f in os.listdir(SH) if f.endswith('.js') and f != 'index.js')
    icons = json.load(open(ICONS))['frames']
    out = ['// АВТОГЕН tools/gen_res_index.py — не править руками.',
           "import { register_scene_data } from './gd/scene.js';",
           "import { register_res, load, Shader, Texture2D, FONTS } from './gd/resources.js';",
           "import { SceneTree } from './gd/node.js';",
           "import { SHADERS } from './shaders/index.js';"]
    for s in scenes:
        out.append(f"import sd_{s} from './scenes_data/{s}.js';")
    out.append('')
    out.append('export const SCENE_DATA = [' + ', '.join('sd_' + s for s in scenes) + '];')
    out.append('for (const d of SCENE_DATA) register_scene_data(d);')
    out.append('SceneTree._loader = load;')
    out.append('for (const n of ' + json.dumps(shaders) + ") register_res(`res://shaders/${n}.gdshader`, () => new Shader(SHADERS[n], `res://shaders/${n}.gdshader`));")
    out.append("register_res('res://assets/fonts/nunito_extrabold.ttf', () => FONTS.extrabold);")
    out.append("register_res('res://assets/fonts/nunito_black.ttf', () => FONTS.black);")
    sizes = {k: [v['sourceSize']['w'], v['sourceSize']['h']] for k, v in sorted(icons.items())}
    out.append('// иконки: кадр атласа «icons» (размер исходного png)')
    out.append('export const ICON_SIZES = ' + json.dumps(sizes, separators=(',', ':')) + ';')
    out.append("for (const [n, [w, h]] of Object.entries(ICON_SIZES)) register_res(`res://assets/icons/${n}.png`, () => new Texture2D('icons', n, w, h));")
    open(os.path.join(ROOT, 'src', 'res_index.js'), 'w').write('\n'.join(out) + '\n')
    print(f'res_index.js: {len(scenes)} scenes/tres, {len(shaders)} shaders, {len(icons)} icons')


if __name__ == '__main__':
    sys.exit(main())
