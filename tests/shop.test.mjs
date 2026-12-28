// 21.7 покупки (сессии 37–38). Shop (autoload/shop.js): каталог (только наши id, порядок ORDER), магазин скрыт без
// платежей, покупка и её итог, засчитать ровно раз по токену, потребить, «Без рекламы» (не потребляется, прячет баннер,
// причины no_ads у межстраничной и баннера, реклама за награду остаётся), восстановление при запуске (getPurchases) и
// после входа. GameState: запасы в сохранении v10 (журнал покупок + потрачено), чистка мусора, слияние с облаком
// (журнал — объединение: две покупки на двух устройствах до синхронизации обе засчитаны; потрачено — максимум; при
// любой эпохе), сброс прогресса покупки не трогает. YSDK: события моста catalog / pay_failed / purchases / purchase /
// auth (и через опрос очереди). Настоящая игра (game.tscn): подсказка из запаса после бесплатных (число на кнопке =
// запас, без значка рекламы), сердце из запаса вместо рекламы, бесплатное продолжение остаётся бесплатным.
// Тексты порта (i18n/port_texts.js): у каждой строки 7 языков и те же %d.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Time } from '../src/core/env.js';
import { Storage } from '../src/core/storage.js';
import { tr, TranslationServer } from '../src/core/i18n.js';
import PORT_TEXTS from '../src/i18n/port_texts.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Shop } from '../src/autoload/shop.js';
import { Transition } from '../src/autoload/transition.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { Game } from '../src/scenes/game/game.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const J = (v) => JSON.stringify(v);
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) tick(); };
GameState.init();
GameState.reset_progress();
GameState.reduce_motion = false;
Audio.play = () => {};
Audio.play_pitched = () => {};
Transition.change_scene = () => {};

// Подделка моста Яндекса: любой вызов — в журнал calls ([имя, ...аргументы]); poll — очередь событий.
const make_bridge = (events = []) => {
  const calls = [];
  const t = { calls, poll: () => { const s = J(events); events = []; return s; } };
  return new Proxy(t, { get(o, k) { if (k in o) return o[k]; if (typeof k !== 'string') return undefined; return (...a) => { calls.push([k, ...a]); }; } });
};
const calls = (b, name) => b.calls.filter((c) => c[0] === name);
const fresh_shop = (bridge = null) => {
  Shop._bridge = null; Shop.ready = false; Shop.error = ''; Shop.catalog = new Map(); Shop.pending = ''; Shop.last_result = '';
  if (bridge) Shop.attach(bridge);
};
const fresh_state = () => {
  GameState.no_ads = false; GameState.shop_paid = new Map(); GameState.shop_spent = { hints: 0, revives: 0 };
  GameState.reset_progress();
};
const saved_shop = () => { const c = Storage.load(GameState.SAVE_PATH); return c && c.progress ? c.progress.shop : null; };
const goal = (id) => Analytics.last(id).params;
// Каталог как его отдаёт ysdk_glue.js (initPayments) + мусор, чужие товары и лишнее поле (currency_image — до сессии 44).
const CATALOG = [
  { id: 'hearts_5', title: '5 сердец', price: '30 RUB', value: '30', currency: 'RUB', currency_image: 'https://y/yan.png' },
  { id: 'gold_100', title: 'чужой товар', price: '10 RUB', value: '10', currency: 'RUB', currency_image: '' },
  null, 'мусор', { title: 'без id' },
  { id: 'no_ads', title: 'Без рекламы', price: '99 RUB', value: '99', currency: 'RUB', currency_image: '' },
  { id: 'hints_10', title: '10 подсказок', price: 49, value: 49, currency: 'RUB' },
];

// ---------- 1. Без платежей магазина нет ----------
fresh_state();
let br = make_bridge();
fresh_shop();
check(!Shop.is_open() && Shop.items().length === 0 && !Shop.can_buy('hints_10'), 'до каталога: магазин скрыт');
check(Shop.buy('hints_10') === false && Shop.pending === '', 'до каталога: buy не идёт');
Shop.attach(br);
check(calls(br, 'initPayments').length === 1 && Shop._bridge === br, 'attach: initPayments один раз');
Shop.refresh_purchases();
check(calls(br, 'loadPurchases').length === 0, 'до каталога: refresh_purchases не просит покупки');
check(J(Shop.ORDER) === J(['no_ads', 'hints_10', 'hearts_5']) && Shop.amount_of('hints_10') === 10 && Shop.amount_of('hearts_5') === 5
  && Shop.kind_of('hearts_5') === 'revives' && Shop.kind_of('gold_100') === '' && Shop.amount_of('gold_100') === 0, 'товары и их наборы');

// ---------- 2. Каталог ----------
let changed = 0;
const on_changed = () => { changed++; };
Shop.changed.connect(on_changed);
Shop.on_catalog(CATALOG);
check(Shop.ready && Shop.is_open() && Shop.error === '' && changed === 1, 'каталог: магазин открыт, changed');
check(J(Shop.items().map((i) => i.id)) === J(Shop.ORDER), 'каталог: только наши id, порядок ORDER: ' + J(Shop.items().map((i) => i.id)));
{
  const h = Shop.catalog.get('hints_10'), r = Shop.catalog.get('hearts_5');
  check(h.price === '49' && h.value === '49' && h.title === '10 подсказок', 'каталог: поля строками ' + J(h));
  // Сессия 44: значок валюты не нужен (цена — текстом), лишнее поле из каталога не берём.
  check(r.price === '30 RUB' && r.currency === 'RUB' && J(Object.keys(r)) === J(['id', 'title', 'price', 'value', 'currency']),
    'каталог: цена и валюта как есть, без значка валюты ' + J(r));
}
Shop.on_catalog([{ id: 'gold_100', title: 'x' }]);
check(Shop.ready && !Shop.is_open() && Shop.items().length === 0 && !Shop.can_buy('hints_10'), 'каталог без наших товаров: магазин скрыт');
Shop.on_catalog('не список');
check(Shop.ready && !Shop.is_open(), 'каталог-мусор: магазин скрыт, без ошибки');
Shop.on_failed('UNAVAILABLE');
check(!Shop.ready && !Shop.is_open() && Shop.error === 'UNAVAILABLE', 'pay_failed: магазин скрыт, причина');
Shop.on_failed('');
check(Shop.error === 'error', 'pay_failed без причины: error');
Shop.on_catalog(CATALOG);
check(Shop.is_open() && Shop.error === '', 'каталог после ошибки: магазин открыт');
Shop.refresh_purchases();
check(calls(br, 'loadPurchases').length === 1, 'после каталога: refresh_purchases просит покупки');

// ---------- 3. Покупка расходуемого ----------
const finished = [];
const on_finished = (id, res) => finished.push([id, res]);
Shop.purchase_finished.connect(on_finished);
check(Shop.buy('gold_100') === false && calls(br, 'purchase').length === 0, 'чужой товар не покупается');
check(Shop.buy('hints_10') === true && Shop.pending === 'hints_10' && J(calls(br, 'purchase')) === J([['purchase', 'hints_10']]), 'buy: окно оплаты hints_10');
check(!Shop.can_buy('hearts_5') && Shop.buy('hearts_5') === false && calls(br, 'purchase').length === 1, 'пока ждём оплату — вторую не начать');
Shop.on_purchase({ id: 'hints_10', ok: true, token: 't1' });
check(GameState.stock_left('hints') === 10 && GameState.has_shop_token('t1'), 'оплачено: +10 подсказок, токен запомнен');
check(J(calls(br, 'consume')) === J([['consume', 't1']]), 'оплачено: покупка потреблена');
check(Shop.pending === '' && Shop.last_result === 'ok' && J(finished.at(-1)) === J(['hints_10', 'ok']), 'итог ok, ожидание снято');
check(J(goal('purchase')) === J({ purchase: { hints_10: 'ok' } }), 'Метрика: purchase ok ' + J(goal('purchase')));
{
  const s = saved_shop();
  check(s && J(s.paid) === J([['t1', 'hints', 10]]) && J(s.spent) === J({ hints: 0, revives: 0 }) && s.no_ads === false, 'сохранено сразу: ' + J(s));
}
Shop.on_purchase({ id: 'hints_10', ok: true, token: 't1' }); // тот же токен второй раз (повтор события)
check(GameState.stock_left('hints') === 10 && calls(br, 'consume').length === 2 && Shop.last_result === 'ok', 'тот же токен: не засчитан второй раз, потреблён');
Shop.buy('hearts_5');
Shop.on_purchase({ id: 'hearts_5', ok: false, reason: 'closed' });
check(GameState.stock_left('revives') === 0 && Shop.last_result === 'failed' && Shop.pending === '', 'отмена оплаты: failed, запаса нет');
check(J(goal('purchase')) === J({ purchase: { hearts_5: 'failed' } }) && J(finished.at(-1)) === J(['hearts_5', 'failed']), 'Метрика: purchase failed');
Shop.buy('hearts_5');
Shop.on_purchase({ ok: false });
check(J(finished.at(-1)) === J(['hearts_5', 'failed']) && Shop.pending === '', 'ошибка без id — итог ожидаемого товара');
Shop.on_purchase({ id: 'hearts_5', ok: true, token: '' });
check(GameState.stock_left('revives') === 0 && Shop.last_result === 'failed', 'оплачено без токена: не засчитано (failed)');
Shop.on_purchase({ id: 'gold_100', ok: true, token: 'g1' });
check(Shop.last_result === 'failed' && !GameState.has_shop_token('g1') && !calls(br, 'consume').some((c) => c[1] === 'g1'), 'чужой товар: failed, не потреблён');
Shop.on_purchase(null);
check(Shop.last_result === 'failed', 'событие-мусор: failed без ошибки');
Shop.buy('hearts_5');
Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'h1' });
check(GameState.stock_left('revives') === 5 && GameState.stock_left('hints') === 10, 'сердца: +5, подсказки не тронуты');

// ---------- 4. «Без рекламы» ----------
YSDK._bridge = br; YSDK.is_available = true; YSDK._sticky_banner = true; YSDK.device_type = 'desktop';
check(YSDK.interstitial_wait_reason() !== 'no_ads' && YSDK.banner_wait_reason() !== 'no_ads', 'до покупки причина no_ads не действует');
check(!Shop.owned('no_ads') && Shop.can_buy('no_ads'), '«Без рекламы» можно купить');
Shop.buy('no_ads');
Shop.on_purchase({ id: 'no_ads', ok: true, token: 'na1' });
check(GameState.no_ads && Shop.last_result === 'ok' && calls(br, 'hideBanner').length === 1, '«Без рекламы»: включено, баннер спрятан');
check(!calls(br, 'consume').some((c) => c[1] === 'na1'), '«Без рекламы» не потребляется');
check(Shop.owned('no_ads') && !Shop.can_buy('no_ads') && Shop.buy('no_ads') === false, 'куплено — второй раз не купить');
check(Shop.can_buy('hints_10') && !Shop.owned('hints_10'), 'расходуемые покупаются снова');
check(YSDK.interstitial_wait_reason() === 'no_ads' && YSDK.banner_wait_reason() === 'no_ads', 'причины рекламы: no_ads');
{
  let done = 0;
  YSDK.show_interstitial(() => { done++; });
  tick();
  check(done === 1 && calls(br, 'showInterstitial').length === 0, 'межстраничной нет, игра идёт дальше');
  YSDK._maybe_show_banner();
  check(calls(br, 'showBanner').length === 0, 'стики-баннер не просится');
  check(YSDK.is_rewarded_available(), 'реклама за награду остаётся');
}
check(saved_shop().no_ads === true, '«Без рекламы» сохранено');
Shop.on_purchases([{ id: 'no_ads', token: 'na1' }]);
check(calls(br, 'hideBanner').length === 1, 'восстановление уже купленного — баннер второй раз не прячется');
YSDK.is_available = false; YSDK._sticky_banner = false; YSDK.device_type = '';

// ---------- 5. Восстановление при запуске (getPurchases) ----------
fresh_state();
br = make_bridge();
fresh_shop(br);
Shop.on_catalog(CATALOG);
GameState.add_stock('hints', 10, 't1'); // прошлый запуск: засчитали, но consume не дошёл
const restored0 = Analytics.count('purchase');
Shop.on_purchases([{ id: 'no_ads', token: 'na1' }, { id: 'hearts_5', token: 'h1' }, { id: 'hints_10', token: 't1' },
  { id: 'gold_100', token: 'g1' }, { id: 'hearts_5', token: '' }, null, 'x']);
check(GameState.no_ads && calls(br, 'hideBanner').length === 1, 'запуск: «Без рекламы» восстановлено');
check(GameState.stock_left('revives') === 5 && GameState.stock_left('hints') === 10, `запуск: сердца засчитаны, подсказки не дважды (${GameState.stock_left('revives')}/${GameState.stock_left('hints')})`);
check(J(calls(br, 'consume').map((c) => c[1]).sort()) === J(['h1', 't1']), 'запуск: потреблены h1 и t1 ' + J(calls(br, 'consume')));
check(Analytics.count('purchase') - restored0 === 1 && J(goal('purchase')) === J({ purchase: { hearts_5: 'restored' } }), 'Метрика: restored один раз');
Shop.on_purchases([{ id: 'hearts_5', token: 'h1' }]);
check(GameState.stock_left('revives') === 5 && Analytics.count('purchase') - restored0 === 1, 'повтор getPurchases: ничего не добавил');
Shop.on_purchases('мусор');
check(GameState.stock_left('revives') === 5, 'getPurchases-мусор: без ошибки');

// ---------- 6. Запасы: тратить, засчитывать ----------
fresh_state();
let shop_sig = 0;
const on_shop = () => { shop_sig++; };
GameState.shop_changed.connect(on_shop);
check(GameState.add_stock('hints', 2, 's1') && shop_sig === 1, 'add_stock: +2, сигнал');
check(GameState.spend_stock('hints') && GameState.spend_stock('hints') && !GameState.spend_stock('hints'), 'тратится ровно запас');
check(GameState.stock_left('hints') === 0 && GameState.shop_spent.hints === 2 && shop_sig === 3, 'потрачено 2, сигналы');
check(!GameState.spend_stock('revives') && !GameState.spend_stock('gold') && GameState.stock_left('gold') === 0, 'пустой и чужой вид не тратятся');
check(!GameState.add_stock('gold', 5, 'x1') && !GameState.add_stock('hints', 0, 'x2') && !GameState.add_stock('hints', -1, 'x3')
  && !GameState.add_stock('hints', '5', 'x4') && !GameState.add_stock('hints', 5, '') && !GameState.add_stock('hints', 5, null)
  && !GameState.add_stock('hints', 5, 's1'), 'add_stock: мусор и повтор токена отклонены');
check(GameState.add_stock('revives', 3.9, 7) && GameState.stock_left('revives') === 3 && GameState.has_shop_token('7'), 'дробное — целое, токен-число — строка');
GameState.shop_changed.disconnect(on_shop);

// ---------- 7. Сохранение v10: формат, загрузка, мусор ----------
fresh_state();
GameState.add_stock('hints', 10, 'tA');
GameState.add_stock('revives', 5, 'tB');
GameState.spend_stock('hints');
GameState.set_no_ads(true);
{
  const d = GameState.get_save_data();
  check(d.version === 10 && J(d.shop) === J({ no_ads: true, paid: [['tA', 'hints', 10], ['tB', 'revives', 5]], spent: { hints: 1, revives: 0 } }), 'v10: shop ' + J(d.shop));
  GameState.no_ads = false; GameState.shop_paid = new Map(); GameState.shop_spent = { hints: 0, revives: 0 };
  GameState.load_game();
  check(GameState.no_ads && GameState.stock_left('hints') === 9 && GameState.stock_left('revives') === 5 && GameState.has_shop_token('tB'), 'загрузка: всё на месте');
  const lvl = GameState.level;
  GameState.apply_save_data({ version: 9, level: lvl }); // сохранение до покупок
  check(!GameState.no_ads && GameState.stock_left('hints') === 0 && GameState.shop_paid.size === 0, 'v9 без shop: пустые покупки');
}
{
  const p = GameState._shop_from_save({ no_ads: 'yes',
    paid: [['a', 'hints', 3], ['a', 'hints', 3], ['', 'hints', 1], ['b', 'gold', 1], ['c', 'revives', -2], ['d', 'revives', 2.7],
      'x', null, [5, 'hints', 1], ['e', 'hints', '7'], ['f', 'hints']],
    spent: { hints: 99, revives: -3 } });
  check(!p.no_ads && J([...p.paid]) === J([['a', { kind: 'hints', amount: 3 }], ['d', { kind: 'revives', amount: 2 }]]), 'мусор в журнале отброшен: ' + J([...p.paid]));
  check(p.spent.hints === 3 && p.spent.revives === 0, 'потрачено: не больше купленного и не меньше 0 ' + J(p.spent));
  const e = GameState._shop_from_save(null);
  check(!e.no_ads && e.paid.size === 0 && J(e.spent) === J({ hints: 0, revives: 0 }), 'shop null: пусто');
  const many = GameState._shop_from_save({ paid: Array.from({ length: 1005 }, (_, i) => ['k' + i, 'hints', 1]) });
  check(many.paid.size === GameState.SHOP_PAID_MAX && many.paid.has('k0'), 'журнал при загрузке не длиннее SHOP_PAID_MAX');
}

// ---------- 8. Облако: слияние ----------
const cloud = (shop, extra = {}) => ({ version: 10, epoch: GameState.epoch, level: GameState.level, shop, ...extra });
fresh_state();
GameState.add_stock('hints', 10, 'dev1'); // купил на этом устройстве
GameState.spend_stock('hints'); GameState.spend_stock('hints'); GameState.spend_stock('hints');
{
  // На другом устройстве до синхронизации — тоже +10 подсказок, своим токеном; там же — сердца и «Без рекламы».
  const changed_ = GameState.merge_save_data(cloud({ no_ads: true, paid: [['dev2', 'hints', 10], ['dev2r', 'revives', 5]], spent: { hints: 1, revives: 2 } }));
  check(changed_, 'слияние: изменилось');
  check(GameState.stock_bought('hints') === 20 && GameState.stock_left('hints') === 17, `две покупки на двух устройствах — обе засчитаны (${GameState.stock_left('hints')})`);
  check(GameState.stock_left('revives') === 3 && GameState.no_ads, 'сердца и «Без рекламы» из облака');
  check(J(saved_shop().paid.map((e) => e[0])) === J(['dev1', 'dev2', 'dev2r']), 'слитое сохранено');
  check(!GameState.merge_save_data(cloud({ no_ads: true, paid: [['dev1', 'hints', 10], ['dev2', 'hints', 10]], spent: { hints: 2, revives: 0 } })),
    'облако без нового — без изменений (тот же токен не дважды)');
  check(GameState.stock_left('hints') === 17, 'тот же токен на обоих — один раз');
}
{
  GameState.wipe_progress(); // эпоха ≥ 1 — чтобы было облако старее
  const lvl = GameState.level;
  const lower = cloud({ paid: [['old', 'revives', 5]], spent: { hints: 0, revives: 0 } }, { epoch: GameState.epoch - 1, level: lvl + 30 });
  check(GameState.merge_save_data(lower) && GameState.has_shop_token('old') && GameState.level === lvl, 'облако старой эпохи: покупки слиты, прогресс нет');
  GameState.complete_level(1, 3, 300);
  const before_stars = GameState.get_stars(1);
  const higher = cloud({ paid: [], spent: { hints: 0, revives: 0 } }, { epoch: GameState.epoch + 1, level: 1, level_stars: {} });
  check(GameState.merge_save_data(higher), 'облако новой эпохи: принято');
  check(before_stars === 3 && GameState.get_stars(1) === 0 && GameState.epoch === higher.epoch, 'новая эпоха: прогресс из облака');
  check(GameState.stock_left('hints') === 17 && GameState.has_shop_token('old') && GameState.no_ads, 'новая эпоха: местные покупки сохранены');
}
{
  const ep = GameState.epoch;
  GameState.wipe_progress();
  check(GameState.epoch === ep + 1 && GameState.level === 1, 'wipe_progress: прогресс сброшен');
  check(GameState.stock_left('hints') === 17 && GameState.no_ads && saved_shop().paid.length === 4, 'wipe_progress: покупки на месте');
  GameState.reset_progress();
  check(GameState.stock_left('revives') === 8 && GameState.no_ads, 'reset_progress: покупки на месте');
}

// ---------- 9. YSDK: события моста ----------
fresh_state();
fresh_shop();
br = make_bridge();
const ysdk_saved = [YSDK._bridge, YSDK.is_available, YSDK.sdk_pending];
YSDK._bridge = br; YSDK.is_available = false;
YSDK._handle_event('init', { lang: 'ru', device: 'mobile' });
check(YSDK.is_available && Shop._bridge === br && calls(br, 'initPayments').length === 1, 'init: платежи подключены');
YSDK._handle_event('catalog', CATALOG);
check(Shop.is_open() && Shop.items().length === 3, 'событие catalog');
YSDK._handle_event('purchases', [{ id: 'hearts_5', token: 'yh1' }]);
check(GameState.stock_left('revives') === 5 && calls(br, 'consume').length === 1, 'событие purchases');
YSDK._handle_event('purchases_failed', 'нет входа');
check(Shop.is_open(), 'purchases_failed: магазин открыт');
YSDK._handle_event('auth', { authorized: true, id: 'u1', cancelled: false });
check(calls(br, 'loadPurchases').length === 1, 'вход в аккаунт: покупки запрошены заново');
Shop.buy('hints_10');
YSDK._handle_event('purchase', { id: 'hints_10', ok: true, token: 'yt1' });
check(GameState.stock_left('hints') === 10 && Shop.last_result === 'ok', 'событие purchase');
YSDK._handle_event('pay_failed', 'UNAVAILABLE');
check(!Shop.is_open(), 'событие pay_failed: магазин скрыт');
{
  const qb = make_bridge([['catalog', [{ id: 'no_ads', title: 'Без рекламы', price: '99 RUB' }]], ['purchases', [{ id: 'no_ads', token: 'q1' }]]]);
  YSDK._bridge = qb; Shop._bridge = qb;
  YSDK._poll_events();
  check(Shop.is_open() && J(Shop.items().map((i) => i.id)) === J(['no_ads']) && GameState.no_ads && calls(qb, 'hideBanner').length === 1,
    'очередь моста: каталог и покупки разобраны');
}
[YSDK._bridge, YSDK.is_available, YSDK.sdk_pending] = ysdk_saved;
fresh_shop();

// ---------- 10. Настоящая игра: подсказка и сердце из запаса ----------
fresh_state();
GameState.learn(0x7fffffff); // обучение пройдено — подсказки не ждут руку
const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
run(3 * DT);
check(game instanceof Game, 'корень game.tscn — Game');
const gb = make_bridge();
const ysdk_g = [YSDK._bridge, YSDK.is_available, YSDK.show_rewarded, YSDK._free_hints];
let ads = 0;
YSDK._bridge = gb; YSDK.is_available = true; YSDK._free_hints = 1;
YSDK.show_rewarded = () => { ads++; };
// Уровень с запасом блоков под 3 подсказки и с сердцами.
let lvl = 12;
for (; lvl < 60; lvl++) { game.start_level(lvl); tick(); if (game.level_data.pieces.length >= 6 && game.hearts.is_limited()) break; }
check(game.level === lvl && game.tray.remaining_count() >= 6 && game.hearts.is_limited(), `уровень L${lvl}: ${game.level_data.pieces.length} блоков, сердца`);
run(0.5);
if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
const H = game.hints;
game.update_hud();
check(H.counter_value() === 1 && game.hint_count.text === '1' && !game.hint_ad_badge.visible, 'запаса нет — на кнопке 1 бесплатная');
// Сессия 48: покупка посреди уровня (или восстановленная/из облака) — число на кнопке сразу, без update_hud.
GameState.add_stock('hints', 2, 'gh1');
check(H.counter_value() === 3 && game.hint_counter.visible && game.hint_count.text === '3' && !game.hint_ad_badge.visible,
  `бесплатная + запас: на кнопке 1 + 2 = 3 (${game.hint_count.text})`);
const rem0 = game.tray.remaining_count();
H.request(); run(1.0);
check(game.tray.remaining_count() === rem0 - 1 && GameState.stock_left('hints') === 2 && goal('hint').hint[Analytics.run_key] === 'free', 'бесплатная подсказка: запас не тронут');
game.update_hud();
check(H.uses_stock() && !H.needs_ad() && H.counter_value() === 2, 'бесплатные кончились — из запаса, без рекламы');
check(game.hint_counter.visible && game.hint_count.text === '2' && !game.hint_ad_badge.visible, 'на кнопке — запас (2), значка рекламы нет');
H.request(); run(1.0);
check(game.tray.remaining_count() === rem0 - 2 && GameState.stock_left('hints') === 1 && ads === 0, 'подсказка из запаса: блок поставлен, −1, без рекламы');
check(goal('hint').hint[Analytics.run_key] === 'stock', 'Метрика: hint stock ' + J(goal('hint')));
H.request(); run(1.0);
game.update_hud();
check(GameState.stock_left('hints') === 0 && H.needs_ad() && !H.uses_stock() && !game.hint_counter.visible && game.hint_ad_badge.visible, 'запас кончился — снова реклама');
H.request();
check(ads === 1 && GameState.stock_left('hints') === 0, 'дальше — реклама, запас не уходит в минус');
H.ad_pending = false;
YSDK.is_available = false;
game.update_hud();
check(!H.uses_stock() && !H.needs_ad(), 'вне Яндекса подсказки бесплатные — запас не тратится');
YSDK.is_available = true;

// Сессия 48 (жалоба: «на следующем уровне 1, хотя купленных больше»): новый уровень — бесплатная + весь запас.
GameState.add_stock('hints', 10, 'gh10');
const lvl2 = lvl + 1;
GameState.clear_attempt(`l:${lvl2}`);
game.start_level(lvl2); tick();
if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
check(game.level === lvl2 && H.used === 0 && H.counter_value() === 11 && game.hint_counter.visible && game.hint_count.text === '11',
  `новый уровень: 1 бесплатная + 10 купленных = 11 (${game.hint_count.text})`);
const rem2 = game.tray.remaining_count();
H.request(); run(1.0);
check(game.tray.remaining_count() === rem2 - 1 && GameState.stock_left('hints') === 10 && game.hint_count.text === '10',
  `первая подсказка — бесплатная: запас 10, на кнопке 10 (${game.hint_count.text})`);
H.request(); run(1.0);
check(game.tray.remaining_count() === rem2 - 2 && GameState.stock_left('hints') === 9 && game.hint_count.text === '9',
  `вторая — из запаса: на кнопке 9 (${game.hint_count.text})`);
// Вернулся на уровень (меню, магазин, перезагрузка): взятые подсказки попытки остаются (сессия 25), поле тоже
// (сессия 49: блоки сохраняются после каждого хода); бесплатная уже потрачена — на кнопке только запас.
game.start_level(lvl2); tick();
check(H.used === 2 && H.free_left() === 0 && game.hint_count.text === '9', `возврат на уровень: бесплатная потрачена, на кнопке запас 9 (${game.hint_count.text})`);
check(game.tray.remaining_count() === rem2 - 2 && game.placed_rects().length === 2, `возврат на уровень: 2 поставленных блока на месте (${game.placed_rects().length})`);
GameState.clear_attempt(`l:${lvl2}`);
game.start_level(lvl); tick();

// Сердца: реклама есть, запас есть — продолжить за купленное. Сессия 57: запас при продолжении не списывается и в
// бесплатные не переносится — попытка живёт на нём (Hearts.on_stock), купленное сгорает только ошибкой.
GameState.add_stock('revives', 1, 'gr1');
game.hearts.left = 0;
game._on_hearts_out();
check(game.hearts_panel.visible && game.hearts_panel.offer === HeartsPanel.Offer.STOCK, 'окно сердец: из запаса вместо рекламы (' + HeartsPanel.OFFER_KEYS[game.hearts_panel.offer] + ')');
check(game.hearts_panel.can_continue(), 'из запаса — «Продолжить» есть');
check(game.hearts_panel.continue_button.subtitle === 'СЕРДЕЦ: 1', `из запаса — подпись «СЕРДЕЦ: 1» (${game.hearts_panel.continue_button.subtitle})`);
game._on_hearts_continue();
check(game.hearts.left === 0 && game.hearts.on_stock && !game.hearts.is_out() && !game.hearts_panel.visible && game.can_play() && ads === 1,
  'за купленное: живёт на запасе, окно закрыто, без рекламы');
check(GameState.stock_left('revives') === 1 && goal('revive').revive[Analytics.run_key] === 'stock', 'запас при продолжении цел, Метрика revive stock');
check(game.lose_heart() && GameState.stock_left('revives') === 0 && game.hearts.is_out() && !game.hearts.on_stock,
  'ошибка — купленное сгорело, запаса нет — сердца кончились');
game._on_hearts_out();
check(game.hearts_panel.offer === HeartsPanel.Offer.AD, 'запас кончился — снова реклама (' + HeartsPanel.OFFER_KEYS[game.hearts_panel.offer] + ')');
GameState.add_stock('revives', 2, 'gr2');
game.hearts_panel.close();
// Рекламы нет, бесплатное не брали — бесплатное остаётся бесплатным; потом (без бесплатного) — из запаса.
game.start_level(lvl); tick();
YSDK.is_available = false;
game.hearts.left = 0;
game._on_hearts_out();
check(game.hearts_panel.offer === HeartsPanel.Offer.FREE, 'без рекламы, бесплатное есть — FREE, не запас');
game._on_hearts_continue();
check(game.hearts.left === 1 && GameState.stock_left('revives') === 2 && goal('revive').revive[Analytics.run_key] === 'free', 'бесплатное продолжение: запас не тронут');
game.hearts.left = 0;
game._on_hearts_out();
check(game.hearts_panel.offer === HeartsPanel.Offer.STOCK && game.hearts_panel.can_continue(), 'без рекламы, бесплатное взято — из запаса');
game._on_hearts_continue();
check(game.hearts.left === 0 && game.hearts.on_stock && !game.hearts.is_out() && GameState.stock_left('revives') === 2,
  'NO_AD -> за купленное: живёт на запасе, запас цел (2)');
// Сессия 58: предела продолжений нет — и после 10 продолжений за купленное предлагается и проходит (было: предел
// revive_max важнее запаса, окно «Продолжений больше нет»).
game.hearts.revives = 10;
game.hearts.left = 0;
game.hearts.on_stock = false;
game._on_hearts_out();
check(game.hearts_panel.offer === HeartsPanel.Offer.STOCK && game.hearts_panel.can_continue(), 'после 10 продолжений — снова за купленное');
game._on_hearts_continue();
check(game.hearts.revives === 11 && game.hearts.on_stock && !game.hearts.is_out() && !game.hearts_panel.visible
  && GameState.stock_left('revives') === 2, 'одиннадцатое продолжение за купленное прошло, запас цел (2)');
game.hearts_panel.close();
// Сессия 58: за рекламу — тоже без предела. Купленных нет; 6 раз подряд сердца кончились — каждый раз «Продолжить» за
// рекламу (AD), досмотрел — уровень продолжается с того же места.
while (GameState.spend_stock('revives')) { /* запас — в ноль */ }
YSDK.is_available = true;
YSDK.show_rewarded = (cb) => { ads++; YSDK.last_ad_result = 'rewarded'; cb(true); };
GameState.clear_attempt(`l:${lvl}`);
game.start_level(lvl); tick();
{
  const ads0 = ads; let all = true;
  for (let i = 0; i < 6; i++) {
    game.hearts.left = 0;
    game._on_hearts_out();
    if (!(game.hearts_panel.visible && game.hearts_panel.offer === HeartsPanel.Offer.AD && game.hearts_panel.can_continue())) all = false;
    game._on_hearts_continue();
    if (game.hearts.is_out() || game.hearts_panel.visible || !game.can_play()) all = false;
  }
  check(all && game.hearts.revives === 6 && ads - ads0 === 6 && GameState.stock_left('revives') === 0,
    `6 продолжений подряд за рекламу, предела нет (продолжений ${game.hearts.revives}, реклам ${ads - ads0})`);
}
[YSDK._bridge, YSDK.is_available, YSDK.show_rewarded, YSDK._free_hints] = ysdk_g;

// ---------- 11. Тексты порта ----------
{
  const langs = ['en', 'tr', 'es', 'pt', 'fr', 'de', 'it'];
  const marks = (s) => (s.match(/%[ds]/g) || []).join('');
  let missing = [];
  for (const [id, row] of Object.entries(PORT_TEXTS)) for (const l of langs) {
    if (!row[l] || marks(row[l]) !== marks(id)) missing.push(`${l}:${id}`);
  }
  check(missing.length === 0, 'port_texts: нет перевода или %d: ' + missing.join(', '));
  const was = TranslationServer.get_locale();
  TranslationServer.set_locale('de');
  check(tr('МАГАЗИН') === 'SHOP' && tr(HeartsPanel.NOTE_CLOSED) !== HeartsPanel.NOTE_CLOSED, 'tr(): строки порта и .po вместе');
  TranslationServer.set_locale(was);
}

Shop.changed.disconnect(on_changed);
Shop.purchase_finished.disconnect(on_finished);
console.log(`shop: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
