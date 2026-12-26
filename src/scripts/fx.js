// Порт scripts/fx.gd (class_name Fx extends RefCounted): мелкие эффекты интерфейса, общие для сцен — «пульс»
// элемента, «подскок» круглой кнопки в тупике, всплывающий текст очков и «штамп» комбо.
import { Vector2 } from '../gd/math.js';
import { preload } from '../gd/resources.js';
import { TRANS_QUAD, TRANS_BACK, EASE_IN, EASE_OUT } from '../gd/tween.js';
import { GameState } from '../autoload/game_state.js';
import { Desktop } from './desktop.js';
import { CandyButton } from './candy_button.js';
import { Juice } from '../scenes/game/juice.js';
import '../scenes/ui/floating_text.js';

const live = (t) => t != null && typeof t.is_valid === 'function' && t.is_valid();
let _ft_scene = null;

export const Fx = {
  get FLOATING_TEXT_SCENE() { return _ft_scene || (_ft_scene = preload('res://scenes/ui/floating_text.tscn')); },
  PULSE_META: Desktop.PULSE_META,
  HOP_META: 'hop_tween',

  // Дважды «пульсирует» элемент (например, кнопку отмены в тупике). Возвращается к масштабу «в покое»: под мышью
  // он чуть больше 1 (Desktop.set_hovered).
  pulse(c) {
    c.pivot_offset = c.size.mul(0.5);
    // Повторный вызов не должен накладывать твины друг на друга; наведение тоже ведёт масштаб.
    for (const key of [Fx.PULSE_META, Desktop.TWEEN_META]) {
      const prev = c.get_meta(key, null);
      if (live(prev)) prev.kill();
    }
    const k = Number(c.get_meta(Desktop.REST_META, 1.0));
    const rest = new Vector2(k, k);
    c.scale = rest.clone();
    const t = c.create_tween();
    c.set_meta(Fx.PULSE_META, t);
    for (let i = 0; i < 2; i++) {
      t.tween_property(c, 'scale', rest.mul(1.2), 0.12).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
      t.tween_property(c, 'scale', rest.clone(), 0.18).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    }
  },

  // Тупик (14.6g): лицо круглой кнопки (CandyButton) дважды подпрыгивает — на dead_hop px и на 55 % от этого,
  // прыжок за dead_hop_time, с; тень остаётся на месте. Не CandyButton или «Меньше движения» — прежний pulse.
  hop(c) {
    if (!(c instanceof CandyButton) || GameState.reduce_motion) {
      Fx.pulse(c);
      return;
    }
    const prev = c.get_meta(Fx.HOP_META, null);
    if (live(prev)) prev.kill();
    c.set_hop(0.0);
    const cfg = Juice.shared_config();
    const half = Math.max(cfg.dead_hop_time, 0.02) * 0.5;
    const t = c.create_tween();
    c.set_meta(Fx.HOP_META, t);
    const set_hop = (v) => c.set_hop(v);
    for (let k = 0; k < 2; k++) {
      const h = cfg.dead_hop * (k === 0 ? 1.0 : 0.55);
      t.tween_method(set_hop, 0.0, h, half).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
      t.tween_method(set_hop, h, 0.0, half).set_trans(TRANS_QUAD).set_ease(EASE_IN);
    }
  },

  // Всплывающий текст (очки, «Отлично!») в точке global_pos на слое layer.
  float_text(layer, text, global_pos, color, font_size) {
    const ft = Fx.FLOATING_TEXT_SCENE.instantiate();
    layer.add_child(ft);
    ft.global_position = global_pos;
    ft.setup(text, color, font_size);
    return ft;
  },

  // Текст комбо (14.4) в точке global_pos на слое layer: «штамп» силы хода power — шрифт combo_text_size +
  // combo_text_grow · сила, влетает с масштабом combo_slam + combo_slam_grow · сила, прибивается с дожимом и
  // лёгкой тряской (JuiceConfig, группа «Линия и серия»). «Меньше движения» — без штампа.
  combo_text(layer, text, global_pos, color, power) {
    const c = Juice.shared_config();
    const p = Math.max(power | 0, 0);
    const ft = Fx.FLOATING_TEXT_SCENE.instantiate();
    layer.add_child(ft);
    ft.global_position = global_pos;
    const calm = GameState.reduce_motion;
    ft.slam(text, color, c.combo_text_size + c.combo_text_grow * p, calm ? 0.0 : c.combo_slam + c.combo_slam_grow * p,
      c.combo_slam_time, calm ? 0.0 : c.combo_slam_trauma);
    return ft;
  },
};
