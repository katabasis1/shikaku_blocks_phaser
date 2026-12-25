// Замена ConfigFile + user://: JSON в localStorage (в iframe Яндекса localStorage может быть закрыт — тогда память).
const PREFIX = 'shikaku_blocks/';
const mem = new Map();
function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
export const Storage = {
  // Раздел файла (ConfigFile.get_section) — объект или null, если файла нет.
  load(path) {
    let s = null;
    const l = ls();
    try { s = l ? l.getItem(PREFIX + path) : null; } catch (e) { s = null; }
    if (s === null) s = mem.has(path) ? mem.get(path) : null;
    if (s === null) return null;
    try { return JSON.parse(s); } catch (e) { return null; }
  },
  save(path, obj) {
    const s = JSON.stringify(obj);
    mem.set(path, s);
    const l = ls();
    try { if (l) l.setItem(PREFIX + path, s); return true; } catch (e) { return false; }
  },
  remove(path) { mem.delete(path); const l = ls(); try { if (l) l.removeItem(PREFIX + path); } catch (e) { /* нет */ } },
};
