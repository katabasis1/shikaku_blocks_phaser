// Конструкторы значений для сгенерированных src/scenes_data/*.js (tools/tscn2js.py).
// V/C/R — значения (клонируются при каждом instantiate), X — внешний ресурс (load по пути), S — подресурс, NP — NodePath.
export const V = (x, y) => ({ $: 'V', x, y });
export const C = (r, g, b, a = 1) => ({ $: 'C', r, g, b, a });
export const R = (x, y, w, h) => ({ $: 'R', x, y, w, h });
export const X = (id) => ({ $: 'X', id });
export const S = (id) => ({ $: 'S', id });
export const NP = (p) => ({ $: 'NP', p });
