// 21.7 (сессия 37): покупки через платежи Яндекса — «Без рекламы», набор подсказок, набор сердец.
// Каталог (id товаров — PRODUCTS ниже, цены и названия) заводит пользователь в консоли Яндекс Игр; товары с другими
// id игра не показывает. Магазин виден (is_open), только когда платежи ответили и в каталоге есть хоть один наш товар.
// Расходуемые (подсказки, сердца) засчитываются в запас GameState и сразу «потребляются» (consumePurchase); токен
// покупки запоминается в сохранении, поэтому необработанная покупка (оплатил, а игра закрылась до consume) при
// следующем запуске засчитывается ровно один раз. «Без рекламы» не потребляется: восстанавливается из getPurchases при
// каждом запуске и после входа в аккаунт. Действие «Без рекламы» — YSDK: нет межстраничной (причина no_ads), стики-
// баннер не показывается и прячется (hideBannerAdv). Реклама за награду остаётся — её игрок выбирает сам.
// События моста (ysdk_glue.js): catalog / pay_failed / purchases / purchase — их передаёт YSDK._handle_event.
import { Signal } from '../core/signal.js';
import { isDict } from '../core/env.js';
import { GameState } from './game_state.js';
import { Analytics } from './analytics.js';

const PRODUCTS = {
  no_ads: { kind: 'no_ads', amount: 0 },
  hints_10: { kind: 'hints', amount: 10 },
  hearts_5: { kind: 'revives', amount: 5 },
};
const s = (v) => (v === null || v === undefined ? '' : String(v));

export const Shop = {
  PRODUCTS,
  ORDER: ['no_ads', 'hints_10', 'hearts_5'],
  // Итог покупки: ok — оплачено и засчитано; failed — окно оплаты закрыто или ошибка (SDK их не различает).
  RESULTS: ['ok', 'failed'],
  changed: new Signal(), // каталог, доступность или «ждём оплату» поменялись
  purchase_finished: new Signal(), // (id, result)

  _bridge: null,
  ready: false, // каталог получен
  error: '', // почему платежей нет (pay_failed)
  catalog: new Map(), // id -> {id, title, price, value, currency}
  pending: '', // id товара, оплату которого ждём
  last_result: '',

  // YSDK после init SDK: подключить платежи (каталог, затем покупки игрока).
  attach(bridge) {
    Shop._bridge = bridge;
    if (bridge && typeof bridge.initPayments === 'function') bridge.initPayments();
  },
  is_open() { return Shop.ready && Shop.items().length > 0; },
  // Сессия 55: магазин показан игроку (кнопки в меню и на уровне, «КУПИТЬ СЕРДЦА» в окне сердец) — открыт и обучение
  // пройдено (GameState.tutorial_done: на уровнях 1–3 нет ни сердец, ни межстраничной рекламы — покупать нечего).
  // Покупки при этом засчитываются как всегда (on_purchases / on_purchase не смотрят на обучение).
  is_shown() { return Shop.is_open() && GameState.tutorial_done(); },
  // Товары магазина в порядке ORDER (только наши id из каталога).
  items() { return Shop.ORDER.filter((id) => Shop.catalog.has(id)).map((id) => Shop.catalog.get(id)); },
  kind_of(id) { return PRODUCTS[id] ? PRODUCTS[id].kind : ''; },
  amount_of(id) { return PRODUCTS[id] ? PRODUCTS[id].amount : 0; },
  owned(id) { return Shop.kind_of(id) === 'no_ads' && GameState.no_ads; },
  can_buy(id) { return Shop.is_open() && Shop.catalog.has(id) && Shop.pending === '' && !Shop.owned(id); },
  buy(id) {
    if (!Shop.can_buy(id)) return false;
    Shop.pending = id;
    Shop._bridge.purchase(id);
    Shop.changed.emit();
    return true;
  },
  // После входа в аккаунт: покупки могли быть сделаны под ним на другом устройстве.
  refresh_purchases() { if (Shop.ready && Shop._bridge && typeof Shop._bridge.loadPurchases === 'function') Shop._bridge.loadPurchases(); },

  // --- События моста ---
  on_catalog(list) {
    Shop.catalog = new Map();
    for (const it of Array.isArray(list) ? list : []) {
      if (!isDict(it)) continue;
      const id = s(it.id);
      if (!PRODUCTS[id]) continue;
      Shop.catalog.set(id, { id, title: s(it.title), price: s(it.price), value: s(it.value), currency: s(it.currency) });
    }
    Shop.ready = true;
    Shop.error = '';
    Shop.changed.emit();
  },
  on_failed(reason) {
    Shop.ready = false;
    Shop.error = s(reason) || 'error';
    Shop.changed.emit();
  },
  // Покупки игрока при запуске: «Без рекламы» — восстановить; необработанные расходуемые — засчитать и потребить.
  on_purchases(list) {
    for (const p of Array.isArray(list) ? list : []) if (isDict(p)) Shop._apply(s(p.id), s(p.token), true);
    Shop.changed.emit();
  },
  on_purchase(data) {
    const d = isDict(data) ? data : {};
    const id = s(d.id) || Shop.pending;
    Shop.pending = '';
    let result = 'failed';
    if (d.ok === true && Shop._apply(id, s(d.token), false)) result = 'ok';
    Shop.last_result = result;
    Analytics.purchase(id, result);
    Shop.purchase_finished.emit(id, result);
    Shop.changed.emit();
  },
  // Засчитать покупку id (token — её токен). restoring — из getPurchases при запуске. true — товар наш.
  _apply(id, token, restoring) {
    const kind = Shop.kind_of(id);
    if (kind === '') return false;
    if (kind === 'no_ads') {
      if (GameState.set_no_ads(true) && Shop._bridge && typeof Shop._bridge.hideBanner === 'function') Shop._bridge.hideBanner();
      return true;
    }
    if (token === '') return false; // без токена нельзя ни потребить, ни защититься от повтора
    if (GameState.add_stock(kind, Shop.amount_of(id), token) && restoring) Analytics.purchase(id, 'restored');
    if (Shop._bridge && typeof Shop._bridge.consume === 'function') Shop._bridge.consume(token);
    return true;
  },
};
