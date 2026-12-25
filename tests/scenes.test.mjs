// Дымовой тест: каждая сцена .tscn (src/scenes_data) инстанцируется в дереве без ошибок, кадр проходит.
// Скрипты, которых ещё нет (scripts_index.js), пропускаются — узел остаётся базового типа.
import { SCENE_DATA } from '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
let ok = 0, bad = 0;
const origWarn = console.warn; const warns = []; console.warn = (...a) => warns.push(a.join(' '));
for (const d of SCENE_DATA) {
  if (d.type !== 'scene' || d.path.startsWith('res://autoload/')) continue; // Audio — модуль JS (autoload/audio.js)
  try {
    const n = load(d.path).instantiate();
    root.add_child(n);
    for (let i = 0; i < 3; i++) SceneTree.frame(1 / 60);
    n.free(); SceneTree.frame(1 / 60);
    ok++;
  } catch (e) { bad++; console.log('FAIL', d.path, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e); }
}
console.warn = origWarn;
const uniq = [...new Set(warns)];
if (process.argv.includes('-v')) for (const w of uniq) console.log('warn:', w);
console.log(`scenes: ok ${ok}, bad ${bad}, warnings ${uniq.length}`);
if (bad) process.exit(1);
