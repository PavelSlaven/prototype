// Каркас прототипа. Экраны продукта — в screens, события показа — в demo, остальное обычно не трогать.
const app = document.querySelector('#app');
const tools = document.querySelector('#tools');
const toast = document.querySelector('#toast');
const root = document.documentElement;
const params = new URLSearchParams(location.search);

// Настройки в <body>: data-proto и data-flow разделяют черновики, data-stage выбирает сцену:
// phone — телефон в рамке, page — сайт во всё окно, screen — игра или программа размером data-size.
const { proto = 'prototype', flow = 'proposed', stage = 'phone', size = '1920x1080' } = document.body.dataset;
const storageKey = `${proto}:${flow}:v1`;
// ?embed=1 — внутри compare.html; data-embed — для srcdoc, где у адреса нет параметров.
const embed = params.has('embed') || 'embed' in document.body.dataset;
if (embed) document.body.classList.add('embed');

// Экран start обязателен: с него начинается показ, туда же ведёт сброс. layers — открытые поверх окна.
const defaults = () => ({ page: 'start', layers: [], name: '' });
let state = load();

function load() {
  try {
    if (params.has('fresh')) {
      localStorage.removeItem(storageKey);
      params.delete('fresh');
      history.replaceState(null, '', location.pathname + (String(params) && `?${params}`));
      return defaults();
    }
    return { ...defaults(), ...JSON.parse(localStorage.getItem(storageKey)) };
  } catch { return defaults(); }
}

// Сцена phone и screen имеет свой размер и масштабируется под окно; ?size=2560x1080 проверяет другой экран.
function fit() {
  const phone = stage === 'phone';
  const framed = stage !== 'page' && (!phone || embed || innerWidth > 560);
  root.classList.toggle('framed', framed);
  if (!framed) return;
  const [w, h] = phone ? [410, 864] : (params.get('size') || size).split('x').map(Number);
  // Над экраном остаётся полоса под меню ···, чтобы оно не закрывало интерфейс.
  const bar = phone || document.fullscreenElement ? 0 : 48;
  const scale = phone
    ? Math.min(1, (innerHeight - 40) / h, (innerWidth - 120) / w)
    : Math.min((innerHeight - bar) / h, innerWidth / w);
  root.style.setProperty('--w', `${w}px`);
  root.style.setProperty('--h', `${h}px`);
  root.style.setProperty('--bar', `${bar}px`);
  root.style.setProperty('--scale', scale);
}
fit();
addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
// Точка указателя в координатах сцены: для подсказок у курсора и перетаскивания.
function point(e) {
  const box = app.getBoundingClientRect();
  const scale = box.width / app.offsetWidth;
  return { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale };
}

let toastTimer;
function notify(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
}
function save() {
  // Хранилища может не быть (просмотр из почты, чужой iframe): показ идёт из памяти.
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
}
// Всё, что ввёл человек, вставлять в шаблоны только через esc().
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function update() {
  save();
  render();
  app.focus({ preventScroll: true });
}
function go(page) {
  state.page = page;
  state.layers = [];
  toast.hidden = true; // иначе сообщение прошлого экрана закроет кнопку на новом
  update();
  app.scrollTop = 0;
}
function openLayer(name) {
  state.layers = [...state.layers, name];
  update();
}
function closeLayer() {
  state.layers = state.layers.slice(0, -1);
  update();
}
function reset() {
  state = defaults();
  go(state.page);
}

// Экран или слой — функция, которая возвращает один корневой элемент.
const screens = {
  proposed: {
    start: () => `<section class="page">
      <h1>Стартовый экран</h1>
      <p>Скопируйте каркас и соберите сценарий продукта. Меню ··· сбрасывает показ.</p>
      <div class="stack">
        <button class="primary" type="button" data-go="next" data-key="Enter">Продолжить</button>
      </div>
    </section>`,
    next: () => `<section class="page">
      <h1>Второй экран</h1>
      <p class="card">Замените каркас экранами продукта. Черновик пишется в localStorage.</p>
      <label class="field">Имя <input data-field="name" autocomplete="name" value="${esc(state.name)}"></label>
      <div class="stack">
        <button class="secondary" type="button" data-open="info" data-key="KeyI">Открыть окно</button>
        <button class="primary" type="button" data-go="start" data-key="Escape">Назад</button>
      </div>
    </section>`,
    info: () => `<section class="layer" role="dialog" aria-label="Окно">
      <div class="panel">
        <h2>Окно поверх экрана</h2>
        <p>Пока оно открыто, экран под ним не нажимается.</p>
        <button class="primary" type="button" data-close data-key="Escape KeyI">Закрыть</button>
      </div>
    </section>`,
  },
  /* current:start */
  // Только для сравнения. Без редизайна удалить вместе с current.html и compare.html.
  // Между метками current:start и current:end — то, что share.ps1 не кладёт в файл нового варианта.
  current: {
    start: () => `<section class="page">
      <h1>Текущий экран</h1>
      <p>Здесь поток, который есть в продукте сейчас.</p>
      <div class="stack">
        <button class="primary" type="button" data-go="next">Далее</button>
      </div>
    </section>`,
    next: () => `<section class="page">
      <h1>Текущий второй экран</h1>
      <div class="stack">
        <button class="primary" type="button" data-go="start">Назад</button>
      </div>
    </section>`,
  },
  /* current:end */
};

// События, которые на показе вызывают вручную из меню ···. Например:
// 'Нет сети': () => { state.offline = true; }, 'Получить урон': () => { state.hp -= 20; }
const demo = {};

function render() {
  const set = screens[flow];
  const names = [set[state.page] ? state.page : 'start', ...state.layers.filter((n) => set[n])];
  app.innerHTML = names.map((n) => set[n]()).join('');
  // Нажимается и слушает клавиши только верхний слой.
  [...app.children].forEach((el, i, all) => { el.inert = i < all.length - 1; });
}

document.querySelector('#demo').innerHTML = Object.keys(demo)
  .map((name) => `<button class="secondary" type="submit" data-demo="${esc(name)}">${esc(name)}</button>`).join('');
document.querySelector('[data-more]').onclick = () => tools.showModal();
tools.addEventListener('click', (e) => {
  const { reset: isReset, full, demo: name } = e.target.dataset;
  if (isReset !== undefined) reset();
  if (full !== undefined) root.requestFullscreen?.().catch(() => {});
  if (name) { demo[name](); update(); }
});
app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-go], [data-open], [data-close]');
  if (!btn) return;
  if (btn.dataset.go) go(btn.dataset.go);
  else if (btn.dataset.open) openLayer(btn.dataset.open);
  else closeLayer();
});
// data-key="KeyI Escape" нажимает кнопку с клавиатуры. Это коды клавиш, поэтому раскладка не важна.
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || tools.open) return;
  if (e.target.matches('input, textarea, select') && e.code !== 'Escape') return;
  if (/^(Enter|NumpadEnter|Space)$/.test(e.code) && e.target.closest('button, a')) return;
  const btn = app.lastElementChild.querySelector(`[data-key~="${e.code}"]:not(:disabled)`);
  if (btn) { e.preventDefault(); btn.click(); }
});
// Поле с data-field="имя" само пишет в state.имя. Без render(): иначе поле потеряет фокус.
app.addEventListener('input', (e) => {
  const { field } = e.target.dataset;
  if (field) { state[field] = e.target.value; save(); }
});
render();
