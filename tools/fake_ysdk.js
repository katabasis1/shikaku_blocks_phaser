// Поддельный YaGames SDK (сессия 41) для tools/pay_e2e.mjs: платежи, игрок с облаком, реклама, лидерборды — без сети.
// Отдаётся вместо /sdk.js. Всё состояние «сервера Яндекса» (облако игрока, неиспользованные покупки, журнал вызовов,
// режим оплаты) — в localStorage 'fake_ysdk', поэтому переживает перезагрузку страницы, как настоящие покупки.
// Управление из теста: window.__fake.set(ключ, значение), window.__fake.state().
//   mode: 'ok' — оплата проходит через 200 мс; 'cancel' — игрок закрыл окно оплаты (reject);
//         'hang' — оплата прошла на «сервере», но ответ в игру не пришёл (игру закрыли до ответа).
//   consume: 'ok' | 'fail' — consumePurchase падает (покупка остаётся в getPurchases).
//   api: 'new' — ysdk.payments; 'old' — ysdk.getPayments(); 'none' — платежей нет (магазин должен быть скрыт).
//   currency: '' — валюта как у живого Яндекса (RUB; сессия 45, раньше YAN); иначе код подменённой валюты, как Currency mock в debug-панели Яндекса:
//         price «<цена> <код>», priceCurrencyCode — этот код (сессия 44; раньше здесь был coin — адрес значка валюты).
//   getPriceCurrencyImage есть, как у настоящего SDK, и пишется в журнал: игра с сессии 44 его не вызывает.
(function () {
  var KEY = 'fake_ysdk';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  var st = load();
  var DEF = { cloud: {}, owned: [], log: [], mode: 'ok', consume: 'ok', api: 'new', currency: '', seq: 0, lang: 'ru', banner: false,
    writes: 0 };
  for (var k in DEF) if (st[k] === undefined) st[k] = DEF[k];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function log(name, arg) { st.log.push([name, arg === undefined ? null : arg]); save(); }
  function later(ms, f) { return new Promise(function (res, rej) { setTimeout(function () { f(res, rej); }, ms); }); }
  save();

  // Каталог как в консоли: три наших товара и один чужой (игра должна его не показывать).
  var CATALOG = [
    { id: 'no_ads', title: 'Без рекламы', description: 'Навсегда', price: '99 RUB', priceValue: '99', priceCurrencyCode: 'RUB' },
    { id: 'hints_10', title: '10 подсказок', description: '', price: '49 RUB', priceValue: '49', priceCurrencyCode: 'RUB' },
    { id: 'hearts_5', title: '5 сердец', description: '', price: '29 RUB', priceValue: '29', priceCurrencyCode: 'RUB' },
    { id: 'gold_100', title: 'Чужой товар', description: '', price: '10 RUB', priceValue: '10', priceCurrencyCode: 'RUB' }];

  var payments = {
    getCatalog: function () {
      log('getCatalog');
      return later(50, function (res) {
        res(CATALOG.map(function (p) {
          var o = {}; for (var k in p) o[k] = p[k];
          if (st.currency) { o.price = o.priceValue + ' ' + st.currency; o.priceCurrencyCode = st.currency; }
          o.getPriceCurrencyImage = function (size) { log('getPriceCurrencyImage', size); return 'https://yastatic.net/currency.png'; };
          return o;
        }));
      });
    },
    getPurchases: function () {
      log('getPurchases');
      return later(50, function (res) {
        res(st.owned.map(function (p) { return { productID: p.id, purchaseToken: p.token, developerPayload: '' }; }));
      });
    },
    purchase: function (o) {
      var id = String((o && o.id) || '');
      log('purchase', id);
      if (st.mode === 'cancel') return later(200, function (res, rej) { rej(new Error('Purchase cancelled')); });
      st.seq += 1;
      var p = { id: id, token: 'tok_' + id + '_' + st.seq };
      st.owned.push(p);
      save();
      if (st.mode === 'hang') return new Promise(function () {});
      return later(200, function (res) { res({ productID: id, purchaseToken: p.token, developerPayload: '' }); });
    },
    consumePurchase: function (token) {
      log('consumePurchase', token);
      if (st.consume === 'fail') return later(20, function (res, rej) { rej(new Error('consume failed')); });
      st.owned = st.owned.filter(function (p) { return p.token !== token; });
      save();
      return later(20, function (res) { res(); });
    },
  };

  var player = {
    isAuthorized: function () { return true; },
    getMode: function () { return ''; },
    getUniqueID: function () { return 'fake_player'; },
    getData: function () { log('getData'); return later(30, function (res) { res(JSON.parse(JSON.stringify(st.cloud))); }); },
    setData: function (d) { st.cloud = JSON.parse(JSON.stringify(d || {})); st.writes += 1; save(); return Promise.resolve(); },
  };

  var ysdk = {
    environment: { i18n: { lang: st.lang } },
    deviceInfo: { type: 'mobile' },
    on: function () {},
    features: { LoadingAPI: { ready: function () { log('ready'); } }, GameplayAPI: { start: function () {}, stop: function () {} } },
    getPlayer: function () { return Promise.resolve(player); },
    adv: {
      showFullscreenAdv: function (o) {
        log('showFullscreenAdv');
        var c = (o && o.callbacks) || {};
        setTimeout(function () { if (c.onOpen) c.onOpen(); if (c.onClose) c.onClose(true); }, 50);
      },
      showRewardedVideo: function (o) {
        log('showRewardedVideo');
        var c = (o && o.callbacks) || {};
        setTimeout(function () { if (c.onOpen) c.onOpen(); if (c.onRewarded) c.onRewarded(); if (c.onClose) c.onClose(); }, 50);
      },
      showBannerAdv: function () { log('showBannerAdv'); st.banner = true; save(); return Promise.resolve({ stickyAdvIsShowing: true }); },
      hideBannerAdv: function () { log('hideBannerAdv'); st.banner = false; save(); return Promise.resolve({ stickyAdvIsShowing: false }); },
    },
    leaderboards: {
      setScore: function () { return Promise.resolve(); },
      getEntries: function () { return Promise.resolve({ entries: [], userRank: 0 }); },
    },
    auth: { openAuthDialog: function () { return Promise.resolve(); } },
    getFlags: function (o) { return Promise.resolve((o && o.defaultFlags) || {}); },
    feedback: {
      canReview: function () { return Promise.resolve({ value: false, reason: 'NO_AUTH' }); },
      requestReview: function () { return Promise.resolve({ feedbackSent: false }); },
    },
  };
  if (st.api === 'old') ysdk.getPayments = function () { log('getPayments'); return Promise.resolve(payments); };
  else if (st.api !== 'none') ysdk.payments = payments;

  window.YaGames = { init: function () { log('init'); return Promise.resolve(ysdk); } };
  window.__fake = {
    state: function () { return load(); },
    set: function (k, v) { st[k] = v; save(); return true; },
  };
})();
