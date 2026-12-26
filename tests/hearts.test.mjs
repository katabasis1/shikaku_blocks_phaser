// Сверка сердец с эталоном tests/hearts_expected.txt: строки M и R (Hearts), W и D (HeartsPanel.offer_for / after_ad).
import { readFileSync } from 'node:fs';
import { Hearts } from '../src/scripts/hearts.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
const path = process.argv[2] || '/tmp/src/shikaku_blocks-main/tests/hearts_expected.txt';
let ok = 0, bad = 0, skip = 0, win = 0;
function run(n_max, revive_max, allow_free, events) {
  const h = new Hearts(); h.reset(n_max); let hints = 0; const steps = [];
  for (const ev of events) {
    if (ev === '-') continue;
    let r = true;
    if (ev === 'L') h.lose(); else if (ev === 'H') hints++; else if (ev === 'A') r = h.try_revive(revive_max, false, allow_free);
    else if (ev === 'F') r = h.try_revive(revive_max, true, allow_free); else r = false;
    steps.push(`${h.left}.${h.mistakes}.${h.revives}.${+h.is_out()}${+h.can_revive(revive_max)}${+h.can_continue_free(allow_free)}${+r}`);
  }
  steps.push(`stars=${h.stars(hints)}`);
  return steps.join(' ');
}
for (const line of readFileSync(path, 'utf8').split('\n')) {
  const l = line.trim(); if (!l || l.startsWith('#')) continue;
  const f = l.split(/\s+/);
  if (f[0] === 'M') {
    const got = Hearts.max_for(+f[1], f[2] === '1', f[3] === '1', +f[4], +f[5], +f[6]);
    got === +f[8] ? ok++ : (bad++, console.log('M', l, 'got', got));
  } else if (f[0] === 'R') {
    const want = l.split(' = ')[1]; const got = run(+f[2], +f[3], f[4] === '1', f[5]);
    got === want ? ok++ : (bad++, console.log('R', l, 'got', got));
  } else if (f[0] === 'W' && f.length === 6) {
    win++;
    const got = HeartsPanel.OFFER_KEYS[HeartsPanel.offer_for(f[1] === '1', f[2] === '1', f[3] === '1')];
    got === f[5] ? ok++ : (bad++, console.log('W', l, 'got', got));
  } else if (f[0] === 'D' && f.length === 6) {
    win++;
    const got = HeartsPanel.AFTER_KEYS[HeartsPanel.after_ad(f[1] === '1', f[2], f[3] === '1')];
    got === f[5] ? ok++ : (bad++, console.log('D', l, 'got', got));
  } else skip++;
}
if (!win) { bad++; console.log('нет строк W/D в эталоне'); }
console.log(`hearts: ok ${ok}, bad ${bad}, окно (W/D) ${win}, неизвестных строк ${skip}`);
process.exit(bad ? 1 : 0);
