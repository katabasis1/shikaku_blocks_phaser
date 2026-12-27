// Сессия 39 (21.7, только порт — в Godot нет): кнопка цены в окне магазина (ShopPanel) — зелёная PillButton
// «сумма + значок валюты». Значок — картинка из SDK (getPriceCurrencyImage; адрес — Shop.catalog, поле currency_image):
// Яндекс требует показывать валюту его значком и в режиме отладки подменяет её на тестовую — модерация проверяет, что
// игра это показала. Пока значок грузится или если он не загрузился (адреса нет, ошибка сети или CORS), подпись —
// строка цены Яндекса целиком («49 YAN»), без значка. Значки кешируются по адресу (CurrencyIcon): один запрос за запуск.
import { TextureRect, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_LEFT, EXPAND_IGNORE_SIZE, STRETCH_KEEP_ASPECT_CENTERED } from '../gd/control.js';
import { CanvasTexture2D } from '../gd/resources.js';
import { Vector2 } from '../gd/math.js';
import { Signal } from '../core/signal.js';
import { PillButton, Tone } from './pill_button.js';

// Холст значка, пикселей (картинка вписывается с сохранением пропорций).
const ICON_PX = 96;
// Значок рядом с суммой: сторона и зазор — доли размера шрифта подписи.
const COIN_K = 1.0;
const GAP_K = 0.2;

export const CurrencyIcon = {
  ICON_PX,
  _cache: new Map(), // адрес -> { url, tex, state: 'loading' | 'ready' | 'failed', done: Signal }
  // Загрузчик (url, ok(картинка), fail()). null — браузерный Image; тесты подменяют.
  loader: null,
  // Значок по адресу: запись кеша (state 'loading' — подождать done) или null, если адреса нет.
  get(url) {
    url = url == null ? '' : String(url);
    if (url === '') return null;
    let e = CurrencyIcon._cache.get(url);
    if (e) return e;
    e = { url, tex: null, state: 'loading', done: new Signal() };
    CurrencyIcon._cache.set(url, e);
    let settled = false;
    const finish = (tex) => {
      if (settled) return;
      settled = true;
      e.tex = tex;
      e.state = tex ? 'ready' : 'failed';
      e.done.emit(e);
    };
    try {
      (CurrencyIcon.loader || CurrencyIcon._load_dom)(url, (img) => finish(CurrencyIcon.to_texture(img)), () => finish(null));
    } catch (_) { finish(null); }
    return e;
  },
  clear() { CurrencyIcon._cache = new Map(); },
  _load_dom(url, ok, fail) {
    const Img = typeof window !== 'undefined' ? window.Image : undefined;
    if (typeof document === 'undefined' || typeof Img !== 'function') { fail(); return; }
    const img = new Img();
    img.crossOrigin = 'anonymous'; // без CORS картинка не загрузится (onerror), а не испортит холст
    img.onload = () => ok(img);
    img.onerror = () => fail();
    img.src = url;
  },
  // Картинка -> CanvasTexture2D ICON_PX × ICON_PX. null — холст «испорчен» (чужая картинка без CORS) или пустой.
  to_texture(img) {
    if (!img) return null;
    const t = new CanvasTexture2D(ICON_PX, ICON_PX);
    const ctx = t.ctx;
    if (!ctx) return t; // без DOM (тесты): пустой холст нужного размера
    const w = img.naturalWidth || img.width || ICON_PX, h = img.naturalHeight || img.height || ICON_PX;
    const k = Math.min(ICON_PX / w, ICON_PX / h);
    try {
      ctx.drawImage(img, (ICON_PX - w * k) / 2, (ICON_PX - h * k) / 2, w * k, h * k);
      ctx.getImageData(0, 0, 1, 1); // бросает SecurityError, если холст испорчен
    } catch (_) { return null; }
    t.emit_changed();
    return t;
  },
};

export class PriceButton extends PillButton {
  static _gd_class = 'Button';
  static COIN_K = COIN_K;
  static GAP_K = GAP_K;

  constructor() {
    super();
    this.tone = Tone.GREEN;
    this.auto_translate_mode = 2; // AUTO_TRANSLATE_MODE_DISABLED: сумму не переводим
    const coin = new TextureRect();
    this.coin = coin;
    coin.name = 'Coin';
    coin.mouse_filter = MOUSE_FILTER_IGNORE;
    coin.expand_mode = EXPAND_IGNORE_SIZE;
    coin.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
    coin.texture_filter = 4; // TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
    coin.visible = false;
    this.face.add_child(coin);
    this.item = null; // товар из Shop.catalog
    this._coin_icon = null; // запись CurrencyIcon (не _icon: это поле Button — его значок)
  }

  // Товар каталога: { price, value, currency, currency_image }.
  set_item(item) {
    this.item = item || null;
    const icon = CurrencyIcon.get(this.item ? this.item.currency_image : '');
    if (icon !== this._coin_icon) {
      if (this._coin_icon) this._coin_icon.done.disconnect(this._on_icon, this);
      this._coin_icon = icon;
      if (icon && icon.state === 'loading') icon.done.connect(this._on_icon, this);
    }
    this._sync_price();
  }
  _on_icon() { this._sync_price(); }

  // Значок есть — сумма и значок; нет — строка цены Яндекса.
  has_coin() { return !!(this._coin_icon && this._coin_icon.state === 'ready' && this._coin_icon.tex && this.item && this.item.value !== ''); }
  static price_text(item) {
    if (!item) return '';
    if (item.price !== '') return item.price;
    return [item.value, item.currency].filter((s) => s !== '').join(' ');
  }

  _sync_price() {
    const coin = this.has_coin();
    this.coin.texture = coin ? this._coin_icon.tex : null;
    this.coin.visible = coin;
    this.text = coin ? this.item.value : PriceButton.price_text(this.item);
    if (this.is_node_ready()) this._sync_caption();
  }

  // Подпись и значок — вместе по центру лица (без значка — как у PillButton).
  _place_captions() {
    super._place_captions();
    if (this.coin == null || !this.coin.visible) return;
    const sz = this.size, fh = sz.y * (1.0 - PillButton.DEPTH_K);
    const font = this.caption.get_theme_font('font'), fs = this.caption.get_theme_font_size('font_size');
    const light = this.tone === Tone.LIGHT;
    const tw = Math.ceil(font.get_string_size(this.caption.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x) + PillButton.outline_for(fs, light);
    const d = Math.round(fs * COIN_K), gap = Math.round(fs * GAP_K);
    const x0 = Math.round((sz.x - (tw + gap + d)) * 0.5);
    this.caption.position = new Vector2(x0, 0.0);
    this.caption.size = new Vector2(tw, fh);
    this.coin.position = new Vector2(x0 + tw + gap, Math.round((fh - d) * 0.5));
    this.coin.size = new Vector2(d, d);
  }
}
