// Общие службы SceneTree Godot для порта: пауза, call_deferred, create_timer, _process автозагрузок.
// Главный цикл (Phaser game.events 'step'/'postrender') зовёт Tree.tick(dt) и Tree.flush_deferred().
export const Tree = {
  paused: false,
  _deferred: [],
  _timers: [], // {left, always, fn, ignore_time_scale}
  _process: [], // {fn, always}
  time_scale: 1.0, // Engine.time_scale (hit-stop)
  frames: 0, // Engine.get_process_frames
  fps: 0, // Engine.get_frames_per_second: кадров за последнюю целую секунду (реальное время)
  _fps_t: 0, _fps_n: 0,
  call_deferred(fn, ...args) { Tree._deferred.push([fn, args]); },
  flush_deferred() {
    // Как Godot: вызванные во время сброса тоже выполняются в этом же кадре.
    for (let i = 0; i < Tree._deferred.length; i++) { const [fn, a] = Tree._deferred[i]; fn(...a); }
    Tree._deferred.length = 0;
  },
  // get_tree().create_timer(sec, process_always, process_in_physics, ignore_time_scale) -> {timeout cb}; вернуть — отмена.
  create_timer(sec, fn, process_always = true, ignore_time_scale = false) {
    const t = { left: sec, always: process_always, fn, ignore: ignore_time_scale, dead: false };
    Tree._timers.push(t);
    return () => { t.dead = true; };
  },
  add_process(fn, always = false) { Tree._process.push({ fn, always }); },
  remove_process(fn) { Tree._process = Tree._process.filter((p) => p.fn !== fn); },
  // dt — реальные секунды кадра.
  tick(dt) {
    Tree.frames++;
    Tree._fps_n++; Tree._fps_t += dt;
    if (Tree._fps_t >= 1.0) { Tree.fps = Tree._fps_n / Tree._fps_t; Tree._fps_n = 0; Tree._fps_t = 0; }
    const scaled = dt * Tree.time_scale;
    for (const p of Tree._process.slice()) if (p.always || !Tree.paused) p.fn(scaled);
    if (Tree._timers.length) {
      const fire = [];
      for (const t of Tree._timers) {
        if (t.dead || (Tree.paused && !t.always)) continue;
        t.left -= t.ignore ? dt : scaled;
        if (t.left <= 0) { t.dead = true; fire.push(t.fn); }
      }
      Tree._timers = Tree._timers.filter((t) => !t.dead);
      for (const f of fire) f();
    }
  },
};
