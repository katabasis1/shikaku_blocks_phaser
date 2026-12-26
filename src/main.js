// Точка входа game.js (вместо движка Godot): Phaser 4 — только цикл кадра, загрузчик и WebGL2-контекст;
// дерево узлов «как Godot» (src/gd/) рисует один Phaser.GameObjects.Extern своим батчером (gd/render.js).
// Порядок запуска = Godot: автозагрузки project.godot [autoload] (Analytics, GameState, Audio, YSDK, Transition,
// Quality) -> run/main_scene (res://scenes/menu/menu.tscn). Оболочка — public/index.html (window.ShikakuBoot).
// Сначала renderer/index.js: в исходниках Phaser цикл BatchHandler.js -> renderer/index -> webgl -> RenderNodes ->
// BatchHandlerQuad -> BatchHandler. Если первым зайти через Game.js (CreateRenderer -> WebGLRenderer), BatchHandlerQuad
// получает недогруженный BatchHandler: «Object prototype may only be an Object or null». Так грузит и phaser.js.
import 'phaser/src/renderer/index.js';
import Game from 'phaser/src/core/Game.js';
import Scene from 'phaser/src/scene/Scene.js';
import Extern from 'phaser/src/gameobjects/extern/Extern.js';
import CONST from 'phaser/src/const.js';
// Плагины сцены и типы файлов регистрируются при импорте (PluginCache / FileTypesManager).
// EventEmitter — обязательный плагин ядра: без него new Game() пишет «Aborting. Core Plugins missing.» и молча
// останавливается (Game.js импортирует eventemitter3 напрямую, регистрация в PluginCache — только в этом модуле).
import 'phaser/src/events/EventEmitter.js';
import 'phaser/src/cameras/2d/CameraManager.js';
import 'phaser/src/gameobjects/DisplayList.js';
import 'phaser/src/gameobjects/UpdateList.js';
import 'phaser/src/gameobjects/GameObjectFactory.js';
import 'phaser/src/gameobjects/GameObjectCreator.js';
import 'phaser/src/scene/ScenePlugin.js';
import 'phaser/src/loader/LoaderPlugin.js';
import 'phaser/src/loader/filetypes/ImageFile.js';
import 'phaser/src/loader/filetypes/JSONFile.js';
import 'phaser/src/loader/filetypes/AtlasJSONFile.js';

import './res_index.js';
import './scripts_index.js';
import { SceneTree } from './gd/node.js';
import { Window } from './gd/scene.js';
import { Renderer } from './gd/render.js';
import { attach_dom } from './gd/input.js';
import { load } from './gd/resources.js';
import { ThemeDB } from './gd/control.js';
import { Color } from './core/color.js';
import { Tree } from './core/tree.js';
import { Analytics } from './autoload/analytics.js';
import { GameState } from './autoload/game_state.js';
import { Audio } from './autoload/audio.js';
import { YSDK } from './autoload/ysdk.js';
import { Transition } from './autoload/transition.js';
import { Quality } from './autoload/quality.js';
import { DEBUG } from './core/env.js';
import { Perf } from './core/perf.js';

const BASE_W = 720, BASE_H = 1280;                       // display/window/size/viewport_*
const CLEAR = new Color(0.482, 0.325, 0.878, 1);         // rendering/environment/defaults/default_clear_color
const MAIN_SCENE = 'res://scenes/menu/menu.tscn';        // application/run/main_scene
const THEME = 'res://theme/main_theme.tres';             // gui/theme/custom
const ASSETS = 'assets/';
const MAX_DT = 0.25;

const boot = (typeof window !== 'undefined' && window.ShikakuBoot) || {};
const canvas = document.getElementById('canvas');

// stretch mode canvas_items + aspect expand: zoom = min(буфер/база), видимая область расширяется по длинной стороне.
function apply_view(root, cw, ch) {
  const z = Math.min(cw / BASE_W, ch / BASE_H);
  root.zoom = z;
  root._set_size(cw / z, ch / z);
}

function supports_webp() {
  try { return document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; }
}

async function load_fonts() {
  if (!document.fonts || !document.fonts.load) return;
  await Promise.all(['"Nunito Black"', '"Nunito ExtraBold"'].map((f) => document.fonts.load('32px ' + f, 'АаBb').catch(() => null)));
}

class Boot extends Scene {
  constructor() { super({ key: 'boot' }); }

  preload() {
    this.load.setPath(ASSETS);
    this.load.atlas('icons', supports_webp() ? 'icons.webp' : 'icons.png', 'icons.json');
    this.load.json('sfx', 'sfx.json');
    this.load.on('progress', (p) => { if (boot.progress) boot.progress(Math.round(p * 100), 100); });
  }

  async create() {
    try {
      await load_fonts();
      this._start();
    } catch (err) {
      console.error(err);
      if (boot.failed) boot.failed(err);
    }
  }

  _start() {
    const gl = this.sys.renderer.gl;
    const R = new Renderer(gl);
    this.R = R;
    // Атлас иконок: кадры Phaser -> {name: {x,y,w,h}} для Texture2D('icons', name).
    const tex = this.textures.get('icons');
    const frames = {};
    for (const name of tex.getFrameNames()) { const f = tex.frames[name]; frames[name] = { x: f.cutX, y: f.cutY, w: f.cutWidth, h: f.cutHeight }; }
    R.add_image('icons', tex.getSourceImage(), frames);

    // Корень и автозагрузки (порядок project.godot).
    const root = new Window();
    SceneTree.root = root;
    root._inside = true; // корень всегда в дереве (как Window в Godot)
    apply_view(root, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const theme = load(THEME);
    if (theme) ThemeDB.project = theme;
    Analytics.init();
    GameState.init();
    Audio.init();
    Audio.load_sfx(ASSETS + 'sfx.mp3', this.cache.json.get('sfx'));
    YSDK.init();
    // Узлы-автозагрузки — дети корня до главной сцены (как в Godot): шторка (слой 100) и качество.
    root.add_child(Transition);
    root.add_child(Quality);

    attach_dom(canvas, {
      dpr: () => { const r = canvas.getBoundingClientRect(); return r.width > 0 ? canvas.width / r.width : (window.devicePixelRatio || 1); },
      on_error: (e) => Analytics.report_error && Analytics.report_error('script', 'input', String(e && e.message)),
    });

    // Смена размера окна оболочкой: буфер холста = видимая область × dpr.
    boot.onResize = (v) => {
      if (!v) return;
      this.scale.resize(v.cw, v.ch);
      apply_view(root, v.cw, v.ch);
    };
    if (boot.fit) boot.fit();

    // Дерево рисует Extern поверх пустой сцены Phaser.
    const ext = new Extern(this);
    // Режим «без отрисовки» (Perf.mode 1, отладка): вместо дерева — только счётчик кадров. Если так становится
    // плавно, тормозит отрисовка (видеочип или вызовы WebGL); если нет — логика, браузер или оболочка.
    const meter_only = { _all_children: () => (Quality.meter ? [Quality.meter] : []) };
    const px = new Uint8Array(4);
    ext.render = (renderer, dc) => {
      const fb = dc.framebuffer ? dc.framebuffer.webGLFramebuffer : null;
      R.time = (R.time + this._dt) % 3600;
      const t0 = performance.now();
      if (Perf.mode === 1) {
        meter_only.content_scale_mode = root.content_scale_mode; meter_only.size = root.size;
        R.render_root(meter_only, fb, dc.width, dc.height, root.zoom, CLEAR);
      } else {
        R.render_root(root, fb, dc.width, dc.height, root.zoom, CLEAR); // Quality: низкое -> VIEWPORT
      }
      const t1 = performance.now();
      Perf.render(t1 - t0);
      // Проба видеочипа: readPixels 1×1 ждёт, пока видеочип дорисует всё отправленное (раз в секунду).
      if (Perf.gpu_due(t1)) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        Perf.gpu_ms = performance.now() - t1;
      }
    };
    this.add.existing(ext);
    this._dt = 0;
    this._ready = true;

    // Отладочная сборка (--debug): дерево доступно из консоли браузера и дымовому тесту (tools/smoke_boot.mjs).
    // game/scene — промо-съёмке (tools/promo/): ручной шаг кадра game.step при остановленном цикле.
    if (DEBUG) window.__shikaku = { SceneTree, GameState, root, game: this.game, scene: this };
    const code = SceneTree.change_scene_to_file(MAIN_SCENE);
    if (code !== 0) throw new Error('main scene not found: ' + MAIN_SCENE);
    // Первый кадр меню — сигнал оболочке (экран загрузки прячется), затем ленивая музыка.
    SceneTree.process_frame.once(() => {
      if (boot.started) boot.started();
      Audio.load_music(ASSETS);
    });
  }

  update() {
    if (!this._ready) return;
    const dt = Math.min(MAX_DT, Math.max(0, this.game.loop.rawDelta / 1000));
    this._dt = dt;
    const t0 = performance.now();
    Perf.begin(t0);
    SceneTree.frame(dt);
    Perf.logic(performance.now() - t0);
  }
}

function start() {
  const v = boot.view ? boot.view() : null;
  // Без раскладки оболочки — та же плотность, что в public/index.html (pixelRatio).
  const W = window.innerWidth, H = window.innerHeight;
  const dpr = boot.pixelRatio ? boot.pixelRatio(W, H) : (window.devicePixelRatio || 1);
  const cw = v ? v.cw : Math.max(1, Math.round(W * dpr));
  const ch = v ? v.ch : Math.max(1, Math.round(H * dpr));
  canvas.width = cw; canvas.height = ch;
  // WebGL2 создаём сами (шейдеры Godot — GLSL ES 3.00) и отдаём Phaser.
  // powerPreference — по умолчанию (правка 26.12): с 'high-performance' Safari iOS 15.5–17 включал медленную загрузку
  // текстур через промежуточный буфер (WebKit bug 276959, исправлено в WebKit 281856@main), у похожих игр — в разы
  // меньше к/с. На ПК с двумя видеокартами 'default' может выбрать встроенную — для нашей 2D-игры её хватает.
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, stencil: false, depth: false, preserveDrawingBuffer: false });
  if (!gl) { const e = new Error('WebGL2 is not supported'); if (boot.failed) boot.failed(e); throw e; }
  const attrs = gl.getContextAttributes ? gl.getContextAttributes() : null;
  Perf.pp = (attrs && attrs.powerPreference) || 'default';
  return new Game({
    type: CONST.WEBGL,
    canvas,
    context: gl,
    width: cw,
    height: ch,
    backgroundColor: '#7b53e0',
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false, wheel: false },
    disableContextMenu: true,
    render: { antialias: true, pixelArt: false, roundPixels: false, transparent: false, clearBeforeRender: false, premultipliedAlpha: true },
    scale: { mode: 0, autoCenter: 0 },
    fps: { smoothStep: false },
    scene: [Boot],
  });
}

try { start(); } catch (err) { console.error(err); if (boot.failed) boot.failed(err); }
