const app = document.querySelector('#app');
const tools = document.querySelector('#tools');
const toast = document.querySelector('#toast');
const storageKey = 'html-prototype-v1';
const defaults = () => ({ page: 'start' });
let state = defaults();
try { Object.assign(state, JSON.parse(localStorage.getItem(storageKey))); } catch {}

function fitPhone() {
  const scale = Math.min(1, (innerHeight - 40) / 864, (innerWidth - 40) / 410);
  document.documentElement.style.setProperty('--scale', scale);
}
fitPhone();
addEventListener('resize', fitPhone);
if (new URLSearchParams(location.search).has('embed')) document.body.classList.add('embed');

let toastTimer;
function notify(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { notify('Не удалось сохранить черновик'); }
}
function go(page) {
  state.page = page;
  save();
  render();
}
function reset() {
  state = defaults();
  save();
  render();
}

function render() {
  if (state.page === 'next') {
    app.innerHTML = `<section class="page">
      <h1>Второй экран</h1>
      <p class="card">Замените каркас экранами продукта. Черновик пишется в localStorage.</p>
      <div class="stack">
        <button class="primary" type="button" data-go="start">Назад</button>
      </div>
    </section>`;
  } else {
    app.innerHTML = `<section class="page">
      <h1>Стартовый экран</h1>
      <p>Скопируйте каркас и соберите сценарий продукта. Меню ··· сбрасывает показ.</p>
      <div class="stack">
        <button class="primary" type="button" data-go="next">Продолжить</button>
      </div>
    </section>`;
  }
}

document.querySelector('[data-more]').onclick = () => tools.showModal();
tools.addEventListener('click', (e) => {
  if (e.target.matches('[data-reset]')) reset();
});
app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-go]');
  if (btn) go(btn.dataset.go);
});
render();
