// Сессия 39 (21.7, только порт — в Godot нет): кнопка цены в окне магазина (ShopPanel) — зелёная PillButton с ценой
// текстом: сумма и название валюты Яндекса. Сессия 44: значок валюты убран — по просьбе пользователя; поддержка Яндекса
// подтвердила, что для стоимости достаточно только значка или только названия валюты (требования 1.13.2 и 1.13.4).
// Подпись — строка цены из SDK как есть (price, «49 RUB» = «<цена> <код валюты>»; код — какой отдаст Яндекс: RUB, YAN,
// USD…, сессия 45); если её нет — priceValue и priceCurrencyCode через пробел.
// Код валюты не переводим и не пишем сами: в режиме отладки (debug-панель, Currency mock)
// Яндекс подменяет валюту, и модерация проверяет, что игра показала подмену. Длинная цена («12 490 KZT») ужимается, как
// подпись PillButton (caption_size), но глубже — до MIN_FONT_K размера шрифта, а не до 0,75.
import { PillButton, Tone } from './pill_button.js';

export class PriceButton extends PillButton {
  static _gd_class = 'Button';
  static MIN_FONT_K = 0.55;

  constructor() {
    super();
    this.min_font_k = PriceButton.MIN_FONT_K;
    this.tone = Tone.GREEN;
    this.auto_translate_mode = 2; // AUTO_TRANSLATE_MODE_DISABLED: цену и код валюты не переводим
    this.item = null; // товар из Shop.catalog
  }

  // Товар каталога: { price, value, currency }.
  set_item(item) {
    this.item = item || null;
    this.text = PriceButton.price_text(this.item);
    if (this.is_node_ready()) this._sync_caption();
  }

  static price_text(item) {
    if (!item) return '';
    const price = String(item.price ?? '').trim();
    if (price !== '') return price;
    return [item.value, item.currency].map((s) => String(s ?? '').trim()).filter((s) => s !== '').join(' ');
  }
}
