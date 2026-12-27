// Точка входа промо-сборки (сессия 26): игра + window.__promo (tools/promo/promo_page.js). Только для съёмки.
import '../../src/main.js';
import { Promo } from './promo_page.js';
window.__promo = Promo;
// Сессия 40: магазин для tools/ui_shot.mjs --mode shop (подставить каталог без Яндекса).
import { Shop } from '../../src/autoload/shop.js';
window.__shop = Shop;
