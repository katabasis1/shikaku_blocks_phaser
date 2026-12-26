// Порт scenes/ui/floating_text.gd (class_name FloatingText extends Control): всплывающий текст — очки (+40) через
// setup (анимация «float» из floating_text.tscn) и текст комбо («Супер!», 14.4) через slam — «штамп» на твинах
// Juice (hit-stop его останавливает).
import { Control } from '../../gd/control.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { TRANS_QUAD, TRANS_BACK, TRANS_SINE, EASE_IN, EASE_OUT } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { Juice } from '../game/juice.js';

// «Штамп» прибивается чуть мельче 1 и с дожимом возвращается; держится SLAM_HOLD, с, потом всплывает на
// SLAM_RISE px за SLAM_FLY, с, и гаснет.
const SLAM_UNDER = 0.92, SLAM_HOLD = 0.35, SLAM_RISE = 110.0, SLAM_FLY = 0.6;
const ONE = (k) => new Vector2(k, k);

export class FloatingText extends Control {
  static _gd_class = 'Control';
  static SLAM_UNDER = SLAM_UNDER; static SLAM_HOLD = SLAM_HOLD; static SLAM_RISE = SLAM_RISE; static SLAM_FLY = SLAM_FLY;

  constructor() {
    super();
    this.text_label = null;
    this.anim = null;
    this.slam_tween = null; // твин «штампа» (slam; selftest: он — через Juice)
  }

  _ready() {
    this.text_label = this.get_node('Text');
    this.anim = this.get_node('AnimationPlayer');
  }

  setup(text, color = Color.WHITE, font_size = 46) {
    this.text_label.text = text;
    this.text_label.add_theme_color_override('font_color', color);
    this.text_label.add_theme_font_size_override('font_size', font_size);
    this.anim.animation_finished.connect(() => this.queue_free(), this);
    this.anim.play('float');
  }

  // Текст комбо (14.4): влетает с масштабом slam_scale и за slam_time прибивается (в миг касания — тряска с травмой
  // trauma), дожим до 1, держится и всплывает, гаснет. slam_scale <= 1 — без штампа: проявляется за 0,15 с.
  // Твины — через Juice (вне игры — обычные).
  slam(text, color, font_size, slam_scale, slam_time, trauma) {
    const lbl = this.text_label;
    lbl.text = text;
    lbl.add_theme_color_override('font_color', color);
    lbl.add_theme_font_size_override('font_size', font_size);
    const j = Juice.of(this);
    const t = j != null ? j.tween(this) : this.create_tween();
    this.slam_tween = t;
    const y0 = lbl.position.y;
    const m = lbl.modulate.clone(); m.a = 0.0; lbl.modulate = m;
    if (slam_scale > 1.0) {
      lbl.scale = ONE(slam_scale);
      t.tween_property(lbl, 'scale', ONE(SLAM_UNDER), Math.max(slam_time, 0.01)).set_trans(TRANS_QUAD).set_ease(EASE_IN);
      t.parallel().tween_property(lbl, 'modulate:a', 1.0, Math.max(slam_time, 0.01) * 0.6);
      if (trauma > 0.0 && j != null) t.tween_callback(() => j.add_trauma(trauma));
      t.tween_property(lbl, 'scale', ONE(1), 0.12).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    } else {
      lbl.scale = ONE(1);
      t.tween_property(lbl, 'modulate:a', 1.0, 0.15);
    }
    t.tween_interval(SLAM_HOLD);
    t.tween_property(lbl, 'position:y', y0 - SLAM_RISE, SLAM_FLY).set_trans(TRANS_SINE).set_ease(EASE_IN);
    t.parallel().tween_property(lbl, 'modulate:a', 0.0, SLAM_FLY * 0.6).set_delay(SLAM_FLY * 0.4);
    t.tween_callback(() => this.queue_free());
  }
}

register_script('res://scenes/ui/floating_text.gd', FloatingText);
