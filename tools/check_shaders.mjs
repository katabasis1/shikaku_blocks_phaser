// Проверка всех src/shaders/*.js компилятором glslang (GLSL ES 3.00). Нужен /tmp/glslang/bin/glslang:
//   mkdir -p /tmp/glslang && cd /tmp/glslang && tar xzf /files/pod/vendor/glslang-16.7.0-linux.tar.gz
// Запуск: node tools/check_shaders.mjs
import { SHADERS } from '../src/shaders/index.js';
import { VERT_SRC, FRAG_PRELUDE, FRAG_DEFAULT } from '../src/gd/shader_prelude.js';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const G = '/tmp/glslang/bin/glslang';
let bad = 0;
const check = (name, src, stage) => {
  const f = `/tmp/chk_${name}.${stage}`;
  writeFileSync(f, src);
  try { execFileSync(G, [f], { stdio: 'pipe' }); console.log('ok  ', name); }
  catch (e) { bad++; console.log('FAIL', name, String(e.stdout).slice(0, 2000)); }
};
check('vertex', VERT_SRC, 'vert');
check('default', FRAG_DEFAULT, 'frag');
for (const [n, d] of Object.entries(SHADERS)) check(n, FRAG_PRELUDE + d.frag, 'frag');
console.log(bad ? `ОШИБОК: ${bad}` : 'все шейдеры компилируются');
process.exit(bad ? 1 : 0);
