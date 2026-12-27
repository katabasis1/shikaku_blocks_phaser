// Окно магазина (21.7, сессия 40; в Godot нет — только порт). ShopPanel (scenes/ui/shop_panel.js) в рукописной сцене
// shop_panel.tscn: строки по каталогу (порядок Shop.ORDER, товара нет в каталоге — строки нет), иконки, названия с
// набором (%d), «В запасе: N» у расходуемых, цена — PriceButton: значок валюты из SDK (CurrencyIcon: загрузка, кеш по
// адресу, ошибка) или строка цены Яндекса; покупка с кнопки (ждём оплату — цены выключены, «ГОТОВО» и Esc работают),
// итог («Спасибо за покупку!» / «Покупка не прошла»), запас обновлён и «подпрыгнул», «Без рекламы» — «КУПЛЕНО»;
// итог при закрытом окне не показывается; платежи отвалились — окно закрыто; смена языка на лету; цель shop: open;
// на 8 языках названия влезают в колонку (не мельче TITLE_MIN), «КУПЛЕНО» — в кнопку, карточка — в экран 1280.
// Ширины текста здесь — приближение без браузера; глазами и настоящими шрифтами — tools/ui_shot.mjs --mode shop.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load, FONTS } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { Rect2 } from '../src/gd/math.js';
import { InputEventKey, KEY_ESCAPE } from '../src/gd/input.js';
import { TranslationServer, tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Shop } from '../src/autoload/shop.js';
import { ShopPanel } from '../src/scenes/ui/shop_panel.js';
import { PriceButton, CurrencyIcon } from '../src/scripts/price_button.js';
import { PillButton, Tone } from '../src/scripts/pill_button.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const J = (v) => JSON.stringify(v);
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
GameState.reduce_motion = false;
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const run = async (sec) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const esc = () => { const e = new InputEventKey(); e.keycode = KEY_ESCAPE; e.pressed = true; return e; };
const make_bridge = () => {
  const calls = [];
  return new Proxy({ calls, poll: () => '[]' }, { get(o, k) { if (k in o) return o[k]; if (typeof k !== 'string') return undefined; return (...a) => { calls.push([k, ...a]); }; } });
};
const calls = (b, name) => b.calls.filter((c) => c[0] === name);
const fresh = () => {
  Shop._bridge = null; Shop.ready = false; Shop.error = ''; Shop.catalog = new Map(); Shop.pending = ''; Shop.last_result = '';
  GameState.no_ads = false; GameState.shop_paid = new Map(); GameState.shop_spent = { hints: 0, revives: 0 };
  CurrencyIcon.clear(); CurrencyIcon.loader = null;
};
// Загрузчик значков под контролем теста: запросы копятся, ответ — вручную.
const loads = [];
const manual_loader = (url, ok_cb, fail_cb) => { loads.push({ url, ok: ok_cb, fail: fail_cb }); };
const ICON_URL = 'https://yastatic.net/currency/yan.png';
const CATALOG = [
  { id: 'hearts_5', title: '5 сердец', price: '30 YAN', value: '30', currency: 'YAN', currency_image: ICON_URL },
  { id: 'no_ads', title: 'Без рекламы', price: '99 YAN', value: '99', currency: 'YAN', currency_image: ICON_URL },
  { id: 'hints_10', title: '10 подсказок', price: '49 YAN', value: '49', currency: 'YAN', currency_image: ICON_URL },
];

fresh();
TranslationServer.set_locale('ru');
const p = load('res://scenes/ui/shop_panel.tscn').instantiate();
check(p instanceof ShopPanel, 'корень shop_panel.tscn — ShopPanel');
root.add_child(p);
await frames(2);
check(!p.visible && J([...p.rows.keys()]) === J(Shop.ORDER) && p.rows_box.get_child_count() === Shop.ORDER.length, 'закрыто при старте, строка на каждый товар ORDER');
{
  const icons = (id) => p.rows.get(id).row.find_children('*', 'TextureRect', true, false).filter((t) => t.name !== 'Coin')
    .map((t) => t.texture.resource_path.replace(/^.*\//, '')).join();
  check(icons('no_ads') === 'ad.png,slash.png' && icons('hints_10') === 'hint.png' && icons('hearts_5') === 'heart.png', `иконки: ${icons('no_ads')} / ${icons('hints_10')} / ${icons('hearts_5')}`);
  const r = p.rows.get('hints_10');
  check(r.price instanceof PriceButton && r.price.tone === Tone.GREEN && r.price.custom_minimum_size.equals(ShopPanel.PRICE_SIZE)
    && r.price.get_theme_font_size('font_size') === ShopPanel.PRICE_FONT && !r.price.auto_translate && p.done_button.tone === Tone.LIGHT,
  'кнопка цены — зелёная PriceButton без перевода, «ГОТОВО» — светлая');
}

// ---------- 1. Открытие: строки по каталогу, цены строкой, пока значок грузится ----------
const br = make_bridge();
Shop.attach(br);
CurrencyIcon.loader = manual_loader;
Shop.on_catalog(CATALOG);
GameState.add_stock('hints', 10, 'old1');
Analytics.journal.length = 0;
p.open();
await frames(2);
check(p.visible && p.anim.current_animation === 'show' && Analytics.last('shop') && Analytics.last('shop').params.shop === 'open' && Analytics.count('shop') === 1,
  'открытие: анимация show, цель shop: open');
check(p.title_label.text === 'МАГАЗИН' && !p.note_label.visible && p.done_button.caption.text === tr('ГОТОВО'), 'заголовок, итога нет');
for (const id of Shop.ORDER) {
  const r = p.rows.get(id), kind = Shop.kind_of(id);
  check(r.row.visible && r.title.text === fmt(tr(ShopPanel.ROWS[id].title), Shop.amount_of(id)) && r.text.text === tr(ShopPanel.ROWS[id].text)
    && r.stock.visible === (kind !== 'no_ads') && (kind === 'no_ads' || r.stock.text === fmt(tr(ShopPanel.STOCK), GameState.stock_left(kind)))
    && r.price.visible && !r.owned.visible && !r.price.disabled, `${id}: строка «${r.title.text}» / «${r.text.text}» / «${r.stock.text}»`);
}
check(p.rows.get('hints_10').title.text === '+10 ПОДСКАЗОК' && p.rows.get('hearts_5').title.text === '+5 СЕРДЕЦ'
  && p.rows.get('hints_10').stock.text === 'В запасе: 10' && p.rows.get('hearts_5').stock.text === 'В запасе: 0', 'набор в названии, запас');
check(loads.length === 1 && loads[0].url === ICON_URL, `значок: один запрос на адрес, а не на кнопку: ${loads.length}`);
{
  const r = p.rows.get('hints_10');
  check(r.price.text === '49 YAN' && r.price.caption.text === '49 YAN' && !r.price.coin.visible && !r.price.has_coin(), `значок грузится — строка цены: «${r.price.text}»`);
}

// ---------- 2. Значок пришёл: сумма + значок по центру лица ----------
loads[0].ok({ width: 64, height: 64 });
await frames(2);
for (const id of Shop.ORDER) {
  const b = p.rows.get(id).price, item = Shop.catalog.get(id);
  const cap = b.caption, coin = b.coin;
  const fs = cap.get_theme_font_size('font_size');
  const d = Math.round(fs * PriceButton.COIN_K), gap = Math.round(fs * PriceButton.GAP_K);
  const left = cap.position.x, right = coin.position.x + coin.size.x;
  const fh = b.size.y * (1 - PillButton.DEPTH_K);
  check(b.has_coin() && coin.visible && coin.texture === CurrencyIcon.get(ICON_URL).tex && b.text === item.value && cap.text === item.value
    && coin.size.x === d && Math.abs(coin.position.x - (left + cap.size.x + gap)) < 0.5 && Math.abs(left + right - b.size.x) <= 1
    && left >= 0 && right <= b.size.x && Math.abs(coin.position.y + d * 0.5 - fh * 0.5) <= 0.5,
  `${id}: «${cap.text}» ${left}…${right} в ${b.size.x}, значок ${coin.position} ${coin.size}`);
}
{
  // Нет адреса / ошибка загрузки / пустая сумма — строка цены Яндекса целиком.
  const b = new PriceButton();
  b.set_item({ price: '15 YAN', value: '15', currency: 'YAN', currency_image: '' });
  const no_url = [b.text, b.coin.visible];
  b.set_item({ price: '', value: '15', currency: 'YAN', currency_image: 'https://x/bad.png' });
  loads[loads.length - 1].fail();
  const failed = [b.text, b.coin.visible, CurrencyIcon.get('https://x/bad.png').state];
  b.set_item({ price: '7 YAN', value: '', currency: 'YAN', currency_image: ICON_URL });
  const no_value = [b.text, b.coin.visible];
  b.set_item(null);
  check(J(no_url) === J(['15 YAN', false]) && J(failed) === J(['15 YAN', false, 'failed']) && J(no_value) === J(['7 YAN', false]) && b.text === '',
    `без значка: ${J(no_url)} ${J(failed)} ${J(no_value)}`);
  // Загрузчик бросил исключение — тоже «failed», а не падение.
  CurrencyIcon.loader = () => { throw new Error('boom'); };
  check(CurrencyIcon.get('https://x/throw.png').state === 'failed' && CurrencyIcon.get('') === null && CurrencyIcon.get(null) === null, 'загрузчик бросил — failed; пустой адрес — null');
  CurrencyIcon.loader = manual_loader;
  b.free();
}

// ---------- 3. Покупка с кнопки: ждём оплату, итог, запас ----------
sounds.length = 0;
const rh = p.rows.get('hints_10');
rh.price.pressed.emit();
check(Shop.pending === 'hints_10' && J(calls(br, 'purchase')) === J([['purchase', 'hints_10']]) && sounds[0] === Audio.CLICK, 'цена — окно оплаты hints_10, щелчок');
check(Shop.ORDER.every((id) => p.rows.get(id).price.disabled) && !p.done_button.disabled, 'пока ждём оплату: цены выключены, «ГОТОВО» — нет');
p.rows.get('hearts_5').price.pressed.emit();
check(calls(br, 'purchase').length === 1, 'вторая покупка, пока ждём, не начинается');
sounds.length = 0;
Shop.on_purchase({ id: 'hints_10', ok: true, token: 'p1' });
check(p.note === ShopPanel.NOTE_OK && p.note_label.visible && p.note_label.text === tr(ShopPanel.NOTE_OK)
  && p.note_label.get_theme_color('font_color').equals(ShopPanel.OK_COLOR) && sounds.includes(Audio.STAR), 'оплачено: «Спасибо за покупку!», звезда');
check(rh.stock.text === 'В запасе: 20' && GameState.stock_left('hints') === 20 && Shop.ORDER.every((id) => !p.rows.get(id).price.disabled),
  `запас ${rh.stock.text}, цены снова включены`);
check(Math.abs(rh.stock.scale.x - ShopPanel.PULSE_SCALE) < 1e-6, `запас «подпрыгнул»: ${rh.stock.scale.x}`);
await run(ShopPanel.PULSE_TIME + 0.05);
check(Math.abs(rh.stock.scale.x - 1) < 1e-6, `запас вернулся к 1: ${rh.stock.scale.x}`);
p.rows.get('hearts_5').price.pressed.emit();
Shop.on_purchase({ id: 'hearts_5', ok: false });
check(p.note === ShopPanel.NOTE_FAILED && p.note_label.text === tr(ShopPanel.NOTE_FAILED) && p.note_label.get_theme_color('font_color').equals(ShopPanel.FAILED_COLOR)
  && p.rows.get('hearts_5').stock.text === 'В запасе: 0' && !p.rows.get('hearts_5').price.disabled, 'не прошла: «Покупка не прошла», запас прежний');
// Новая покупка убирает прошлый итог.
p.rows.get('hearts_5').price.pressed.emit();
check(p.note === '' && !p.note_label.visible, 'новая покупка — итог убран');
Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'p2' });
check(p.rows.get('hearts_5').stock.text === 'В запасе: 5' && p.note === ShopPanel.NOTE_OK, '+5 сердец');

// ---------- 4. «Без рекламы» — «КУПЛЕНО» ----------
const rn = p.rows.get('no_ads');
rn.price.pressed.emit();
Shop.on_purchase({ id: 'no_ads', ok: true, token: 'n1' });
check(GameState.no_ads && rn.owned.visible && !rn.price.visible && rn.owned.text === tr(ShopPanel.OWNED) && !Shop.can_buy('no_ads')
  && calls(br, 'hideBanner').length === 1, '«Без рекламы» куплено: «КУПЛЕНО» вместо цены, баннер спрятан');
check(Math.abs(rn.owned.scale.x - ShopPanel.PULSE_SCALE) < 1e-6, '«КУПЛЕНО» «подпрыгнуло»');
await run(ShopPanel.PULSE_TIME + 0.05);
rn.price.pressed.emit();
check(calls(br, 'purchase').filter((c) => c[1] === 'no_ads').length === 1, '«Без рекламы» второй раз не покупается');

// ---------- 5. «ГОТОВО», Esc; итог при закрытом окне ----------
let closed = 0;
p.closed.connect(() => closed++);
sounds.length = 0;
p.done_button.pressed.emit();
check(!p.visible && closed === 1 && sounds[0] === Audio.CLICK, '«ГОТОВО» закрывает, щелчок');
root._handled = false;
p._unhandled_input(esc());
check(closed === 1 && !root.is_input_handled(), 'закрытое окно Esc не ловит');
p.open();
p.rows.get('hints_10').price.pressed.emit();
root._handled = false;
p._unhandled_input(esc());
check(!p.visible && closed === 2 && root.is_input_handled() && Shop.pending === 'hints_10', 'пока ждём оплату, Esc закрывает окно (итог засчитает Shop)');
Shop.on_purchase({ id: 'hints_10', ok: true, token: 'p3' });
check(GameState.stock_left('hints') === 30 && p.note === '' && !p.visible, 'итог при закрытом окне: засчитан, окно не открылось');
p.open();
check(p.note === '' && !p.note_label.visible && p.rows.get('hints_10').stock.text === 'В запасе: 30', 'новое открытие — без старого итога, свежий запас');
// Запас потратили в игре (progress_changed) — строка обновилась.
GameState.shop_spent.hints += 3;
GameState.progress_changed.emit();
check(p.rows.get('hints_10').stock.text === 'В запасе: 27', `запас после траты: ${p.rows.get('hints_10').stock.text}`);

// ---------- 6. Каталог без части товаров; платежи отвалились ----------
Shop.on_catalog([CATALOG[2]]);
check(p.visible && p.rows.get('hints_10').row.visible && !p.rows.get('no_ads').row.visible && !p.rows.get('hearts_5').row.visible, 'в каталоге один товар — одна строка');
Shop.on_failed('UNAVAILABLE');
check(!p.visible && closed === 3, `платежи отвалились — окно закрыто: ${p.visible} ${closed}`);
Shop.on_catalog(CATALOG);

// ---------- 7. «Меньше движения»: без «подпрыгивания» ----------
GameState.reduce_motion = true;
p.open();
p.rows.get('hearts_5').price.pressed.emit();
Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'p4' });
check(p.rows.get('hearts_5').stock.scale.x === 1 && p.note === ShopPanel.NOTE_OK, '«Меньше движения»: запас не прыгает');
GameState.reduce_motion = false;

// ---------- 8. Языки: на лету и что всё влезает ----------
GameState.no_ads = false;
p.set_note(ShopPanel.NOTE_FAILED); // самое высокое окно: с итогом
await run(0.35); // анимация show доиграла (масштаб карточки 1)
const room = (b, text) => {
  const font = b.get_theme_font('font'), fs0 = b.get_theme_font_size('font_size'), light = b.tone === Tone.LIGHT;
  const fs = PillButton.caption_size(font, text, fs0, light, b.size);
  const w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + PillButton.outline_for(fs, light);
  return w <= b.size.x - 2 * PillButton.FIT_PAD_K * b.size.y && fs >= Math.ceil(fs0 * PillButton.MIN_FONT_K);
};
for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(loc);
  await frames(2);
  check(p.title_label.text === tr('МАГАЗИН') && p.note_label.text === tr(ShopPanel.NOTE_FAILED) && (loc === 'ru' || p.title_label.text !== 'МАГАЗИН'),
    `${loc}: заголовок «${p.title_label.text}» и итог переведены на лету`);
  const card = p.card.get_global_rect();
  check(card.position.y >= 0 && card.end.y <= 1280 && card.size.x === 640, `${loc}: карточка ${card.position} ${card.size} не в экране 720×1280`);
  for (const id of Shop.ORDER) {
    const r = p.rows.get(id);
    const fs = r.title.get_theme_font_size('font_size');
    const w = FONTS.black.get_string_size(r.title.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    check(r.title.text === ShopPanel.row_title(id) && fs >= ShopPanel.TITLE_MIN && w <= ShopPanel.TEXT_W, `${loc}: «${r.title.text}» ${w} px при ${fs}`);
    const rr = r.row.get_global_rect(), pr = r.price.get_global_rect(), tx = r.title.get_parent().get_global_rect();
    check(card.encloses(rr) && rr.encloses(pr) && tx.end.x <= pr.position.x && r.price.size.equals(ShopPanel.PRICE_SIZE),
      `${loc} ${id}: строка ${rr.position}+${rr.size}, текст до ${tx.end.x}, цена ${pr.position}+${pr.size}`);
    if (Shop.kind_of(id) !== 'no_ads') check(r.stock.text === fmt(tr(ShopPanel.STOCK), GameState.stock_left(Shop.kind_of(id))), `${loc} ${id}: запас «${r.stock.text}»`);
  }
  const own = p.rows.get('no_ads').owned, ofs = own.get_theme_font_size('font_size');
  const ow = FONTS.black.get_string_size(own.text, HORIZONTAL_ALIGNMENT_LEFT, -1, ofs).x;
  check(own.text === tr(ShopPanel.OWNED) && ofs === ShopPanel.owned_size(FONTS.black, own.text) && ofs >= ShopPanel.OWNED_MIN
    && ow <= ShopPanel.PRICE_SIZE.x - 2 * ShopPanel.OWNED_PAD, `${loc}: «${own.text}» ${ow} px при ${ofs} в ${ShopPanel.PRICE_SIZE.x}`);
  check(room(p.done_button, p.done_button.caption.text), `${loc}: «${p.done_button.caption.text}» не влезает`);
}
TranslationServer.set_locale('ru');
await frames(1);
p.close();
check(!p.visible, 'закрыто');
p.queue_free();
await frames(1);
fresh();
console.log(`shop_panel: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
