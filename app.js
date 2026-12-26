const $ = id => document.getElementById(id);
const KEY = 'progress';
const TABS = { study: 'Вивчення', practice: 'Практика', review: 'Повторення', traps: 'Пастки', stats: 'Статистика' };
const STATUS = { new: 'нова', learning: 'вчу', known: 'знаю' };
const PIECE = { p: 'пішак', n: 'кінь', b: 'слон', r: 'тура', q: 'ферзь', k: 'король' };
const SHAPE = {
  p: '<circle cx="22.5" cy="13.5" r="5.5"/><path d="M22.5 18c-4 0-6 2-6 4 0 1.500 1 2.500 2 3-1 5-6 6-6.500 12h21c-.5-6-5.500-7-6.500-12 1-.5 2-1.500 2-3 0-2-2-4-6-4z"/>',
  r: '<path d="M12 9h5v3h3.500V9h4v3H28V9h5v8l-3 3v11l3 3v4H12v-4l3-3V20l-3-3zM15 20h15M15 31h15"/>',
  b: '<path d="M22.500 10c-5 4-8 8-8 13 0 3 2 5 3 6l-1 4h-5v4h22v-4h-5l-1-4c1-1 3-3 3-6 0-5-3-9-8-13zM22.500 16v8M18.500 20h8M17.500 29h10"/><circle cx="22.500" cy="7.500" r="2.500"/>',
  n: '<path d="M13 37c0-8 9-10 9-17-2 2-5 3-7 3l-3 4-4-2c0-5 4-8 6-13V7l4 3c10-1 17 6 17 16 0 5-1 8-1 11z"/><circle cx="17" cy="15.500" r="1"/>',
  q: '<path d="M8 13l6 11 1-15 7.500 14L30 9l1 15 6-11-4 17v3l1 4H11l1-4v-3zM12 30h21"/><circle cx="8" cy="12" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="30" cy="8" r="2"/><circle cx="37" cy="12" r="2"/>',
  k: '<path d="M22.500 13V5M19 8h7M22.500 13c-3 0-4 3-3 6-4-4-12-2-12 4 0 4 4 6 5 9v5h20v-5c1-3 5-5 5-9 0-6-8-8-12-4 1-3 0-6-3-6zM12.500 32h20"/>',
};

const ITEMS = OPENINGS.flatMap(o => [
  ...o.lines.map(l => ({ ...l, opening: o, trap: false })),
  ...o.traps.map(l => ({ ...l, opening: o, trap: true })),
]);
const byId = id => ITEMS.find(i => i.id === id);
const TRAINABLE = ITEMS.filter(i => !i.avoid).map(i => i.id);

// Спільні перші ходи кількох ліній — це один хід користувача: його слабкість пишемо в першу з них.
const path = (item, ply) => item.moves.slice(0, ply).map(m => m[0]).join(' ');
const home = (item, ply) => item.trap ? item.id
  : ITEMS.find(i => !i.trap && i.opening.side === item.opening.side && path(i, ply) === path(item, ply)).id;

// --- Збереження ---
// Кожна лінія має свій ключ: одне значення у хмарі Telegram обмежене 4096 символами.
// KEY — старий спільний запис. Лише читаємо його, щоб не втратити прогрес із першої версії.
const tg = window.Telegram?.WebApp;
const cloud = tg?.initData && tg.isVersionAtLeast('6.9') ? tg.CloudStorage : null;
let progress = {};

const keyOf = id => 'p_' + id;

async function load() {
  const keys = [KEY, ...TRAINABLE.map(keyOf)];
  const saved = cloud
    ? await new Promise((ok, fail) => cloud.getItems(keys, (err, v) => err ? fail(new Error(err)) : ok(v)))
    : Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)]));
  const all = JSON.parse(saved[KEY] || '{}');
  for (const id of TRAINABLE) if (saved[keyOf(id)]) all[id] = JSON.parse(saved[keyOf(id)]);
  return all;
}

const changed = new Set();
function save() {
  let told = false;
  const failed = id => {
    changed.add(id); // спробуємо ще раз під час наступного збереження
    if (!told) { told = true; alert('Не вдалося зберегти прогрес. Перевірте з’єднання.'); }
  };
  const ids = [...changed];
  changed.clear();
  for (const id of ids) {
    const text = JSON.stringify(progress[id]);
    try {
      if (cloud) cloud.setItem(keyOf(id), text, err => { if (err) failed(id); });
      else localStorage.setItem(keyOf(id), text);
    } catch { failed(id); }
  }
}

// --- Списки ---
let tab = 'study', S = null;
// Запис для зміни: його буде збережено наступним save().
const rec = id => { changed.add(id); return progress[id] ??= Srs.fresh(); };
const tag = id => { const s = Srs.status(progress[id]); return `<span class="tag ${s}">${STATUS[s]}</span>`; };
const row = (act, id, title, sub, right = '') =>
  `<button class="row" data-act="${act}" data-id="${id}"><span>${title}${sub ? `<small>${sub}</small>` : ''}</span>${right}</button>`;
const dueNow = last => Srs.due(progress, TRAINABLE, Srs.today(), last);
const percent = r => r?.total ? Math.round(100 * r.good / r.total) + '% правильних ходів' : 'ще не тренували';

function weakList() {
  const list = TRAINABLE.flatMap(id => Object.entries(progress[id]?.weak || {}).map(([ply, n]) => ({ item: byId(id), ply: +ply, n })))
    .sort((a, b) => b.n - a.n).slice(0, 5);
  if (!list.length) return '';
  return '<h2>Слабкі ходи</h2><p class="muted">Тут ви помилялися. Хід зникне, коли кілька разів зіграєте його правильно.</p>' +
    list.map(({ item, ply }) => row('practice', item.id, label(ply, item), ply ? `Після ${label(ply - 1, item)}. ${item.name}` : item.opening.name)).join('');
}

const PAGES = {
  study: () => `<h1>Вивчення</h1><p class="muted">Пройдіть лінію хід за ходом і дізнайтеся, навіщо кожен хід.</p>` +
    OPENINGS.map(o => `<h2>${o.name}</h2><p class="muted">${o.about}</p>` +
      o.lines.map(l => row('study', l.id, l.name, '', tag(l.id))).join('')).join(''),

  practice: () => `<h1>Практика</h1><p class="muted">Ви ходите самі, тренажер відповідає за суперника.</p>` +
    OPENINGS.map(o => `<h2>${o.name}</h2>` +
      row('random', o.id, 'Випадкова лінія', 'Слабкі й нові лінії випадають частіше') +
      o.lines.map(l => row('practice', l.id, l.name, percent(progress[l.id]), tag(l.id))).join('')).join(''),

  review: () => {
    const n = dueNow().length, started = TRAINABLE.filter(id => progress[id]?.runs);
    if (!started.length) return `<h1>Повторення</h1><p>Тут з’являться лінії, які ви вже тренували. Почніть із практики.</p>
      <button class="btn main" data-act="tab" data-id="practice">До практики</button>`;
    if (!n) {
      const days = Math.min(...started.map(id => progress[id].due)) - Srs.today();
      return `<h1>Повторення</h1><p>На сьогодні все повторено. Наступна лінія: ${days === 1 ? 'завтра' : `через ${days} дн.`}</p>`;
    }
    return `<h1>Повторення</h1><p class="big">${n}</p><p>Стільки ліній чекають на повторення. Першими йдуть ті, де ви помилялися. Після помилки лінія повертається, доки ви не пройдете її чисто.</p>
      <button class="btn main" data-act="review">Почати</button>`;
  },

  traps: () => `<h1>Пастки</h1><p class="muted">Типові помилки в дебюті: як покарати за них і як не попастися.</p>` +
    OPENINGS.filter(o => o.traps.length).map(o => `<h2>${o.name}</h2>` + o.traps.map(t =>
      row('study', t.id, t.name, t.avoid ? 'Не попадіться самі' : 'Покарайте суперника' + (t.instead ? `. Інший варіант: ${t.instead}` : ''), t.avoid ? '' : tag(t.id))).join('')).join(''),

  stats: () => {
    const n = { new: 0, learning: 0, known: 0 };
    let good = 0, total = 0;
    for (const id of TRAINABLE) {
      n[Srs.status(progress[id])]++;
      good += progress[id]?.good || 0; total += progress[id]?.total || 0;
    }
    const all = TRAINABLE.length, w = k => `<span class="${k}" style="width:${100 * n[k] / all}%"></span>`;
    return `<h1>Статистика</h1>
      <div class="totals"><div><span class="big">${n.known} з ${all}</span><br><span class="muted">ліній і пасток знаєте</span></div>
      <div><span class="big">${total ? Math.round(100 * good / total) + '%' : '—'}</span><br><span class="muted">правильних ходів</span></div></div>
      <div class="bar" aria-hidden="true">${w('known')}${w('learning')}</div>
      <p class="muted" style="margin-top:8px">Знаю: ${n.known}. Вчу: ${n.learning}. Нові: ${n.new}. «Знаю» — це три чисті проходження у свій день.</p>` + weakList() +
      OPENINGS.map(o => `<h2>${o.name}</h2>` + ITEMS.filter(i => i.opening === o && !i.avoid)
        .map(i => row(i.trap ? 'study' : 'practice', i.id, i.name, percent(progress[i.id]), tag(i.id))).join('')).join('');
  },
};

function showTab(t) {
  tab = t; S = null;
  tg?.BackButton?.hide();
  $('view').innerHTML = PAGES[t]();
  $('tabs').hidden = false;
  $('tabs').innerHTML = `<div>${Object.entries(TABS).map(([k, v]) =>
    `<button data-act="tab" data-id="${k}"${k === t ? ' aria-current="page"' : ''}>${v}</button>`).join('')}</div>`;
  scrollTo(0, 0);
}

// --- Дошка ---
// mode: study | practice; from: звідки прийшли (list | random | review)
function open(id, mode, from = 'list') {
  const item = byId(id), start = mode === 'practice' ? item.from || 0 : 0;
  S = {
    item, mode, from, ply: start, sel: null, tried: null, missed: false, shown: false, failed: false, note: '',
    ...Chess.replay(item.moves.map(m => m[0])),
  };
  $('tabs').hidden = true;
  tg?.BackButton?.show();
  if (mode === 'practice') {
    if (start) S.note = `<p>Суперник щойно зіграв ${label(start - 1)}. Покарайте його за помилку.</p>`;
    reply();
  }
  draw();
  scrollTo(0, 0);
}

const label = (i, item = S.item) => `${(i >> 1) + 1}${i % 2 ? '…' : '.'}${item.moves[i][0]}`;
const finished = () => S.ply === S.item.moves.length;
const myTurn = () => S.mode === 'practice' && !finished() && S.pos[S.ply].white === (S.item.opening.side === 'w');

function reply() {
  if (finished() || myTurn()) return;
  const s = S;
  setTimeout(() => {
    if (S !== s) return;
    S.note += `<p>Суперник: <b>${label(S.ply)}</b>. Ваш хід.</p>`;
    S.ply++;
    if (finished()) finish();
    draw();
  }, 500);
}

function finish() {
  if (!S.failed) Srs.record(rec(S.item.id), true, Srs.today());
  save();
}

// Перша помилка в лінії записується одразу, щоб її не можна було обійти виходом.
function miss() {
  if (!S.missed && !S.shown) rec(S.item.id).total++;
  if (!S.missed) Srs.mark(rec(home(S.item, S.ply)), S.ply, false);
  S.missed = true;
  if (!S.failed) { S.failed = true; Srs.record(rec(S.item.id), false, Srs.today()); }
  save();
}

function play(m) {
  const want = S.mv[S.ply], [san, why] = S.item.moves[S.ply];
  S.sel = null;
  if (m.from === want.from && m.to === want.to) {
    if (!S.missed && !S.shown) {
      const r = rec(S.item.id); r.good++; r.total++;
      Srs.mark(rec(home(S.item, S.ply)), S.ply, true);
    }
    S.note = `<p><span class="good">${label(S.ply)}</span> ${why}</p>`;
    S.ply++; S.missed = S.shown = false; S.tried = null;
    if (finished()) finish(); else reply();
  } else if (GOOD[path(S.item, S.ply)]?.includes(Chess.san(S.pos[S.ply], m))) {
    S.shown = true; S.tried = null;
    S.note = `<p><span class="good">${Chess.san(S.pos[S.ply], m)} теж добрий хід</span></p>
      <p>Це не помилка, але в цій лінії вчимо <b>${san}</b>. ${why}</p><p>Зіграйте ${san}, щоб продовжити.</p>`;
  } else {
    S.tried = m;
    S.note = `<p><span class="bad">Ви відхилилися від лінії</span></p>
      <p>Ваш хід: ${Chess.san(S.pos[S.ply], m)}. У лінії: <b>${san}</b>. ${why}</p><p>Зіграйте ${san}, щоб продовжити.</p>`;
    miss();
  }
}

function tap(sq) {
  if (!myTurn()) return;
  const pos = S.pos[S.ply], m = S.sel !== null && Chess.moves(pos).find(x => x.from === S.sel && x.to === sq);
  if (m) play(m);
  else S.sel = pos.b[sq] !== '.' && Chess.isWhite(pos.b[sq]) === pos.white && sq !== S.sel ? sq : null;
  draw();
}

function board() {
  const pos = S.pos[S.ply], last = S.mv[S.ply - 1], want = (S.missed || S.shown) && S.mv[S.ply];
  const targets = S.sel === null ? [] : Chess.moves(pos).filter(m => m.from === S.sel).map(m => m.to);
  const order = [...Array(64).keys()];
  if (S.item.opening.side === 'b') order.reverse();
  return order.map((s, i) => {
    const p = pos.b[s], n = Chess.name(s), w = Chess.isWhite(p), cls = ['sq'];
    if (((s >> 3) + s) % 2) cls.push('dark');
    if (want && (s === want.from || s === want.to)) cls.push('right');
    else if (S.tried && s === S.tried.to) cls.push('wrong');
    else if (s === S.sel) cls.push('sel');
    else if (last && (s === last.from || s === last.to)) cls.push('last');
    if (targets.includes(s)) cls.push('dot', p === '.' ? '' : 'full');
    const what = p === '.' ? '' : `, ${w ? 'білий' : 'чорний'} ${PIECE[p.toLowerCase()]}`.replace('ий тура', 'а тура');
    return `<button class="${cls.join(' ')}" data-act="sq" data-id="${s}" aria-label="${n}${what}">` +
      (p === '.' ? '' : `<svg viewBox="0 0 45 45" aria-hidden="true" fill="${w ? '#fff' : '#26302e'}" stroke="${w ? '#26302e' : '#dfe6e1'}" stroke-width="1.600" stroke-linejoin="round" stroke-linecap="round">${SHAPE[p.toLowerCase()]}</svg>`) +
      (i % 8 === 0 ? `<i class="r" aria-hidden="true">${n[1]}</i>` : '') + (i > 55 ? `<i class="f" aria-hidden="true">${n[0]}</i>` : '') + '</button>';
  }).join('');
}

function draw() {
  const { item, mode, ply } = S, end = finished(), len = item.moves.length;
  let note = S.note, buttons;
  if (mode === 'study') {
    note = ply ? `<p><b>${label(ply - 1)}</b> ${item.moves[ply - 1][1]}</p>` : `<p>Ви граєте за ${item.opening.side === 'w' ? 'білих' : 'чорних'}. Натисніть «Далі».</p>`;
    if (end && item.lesson) note += `<p><b>Висновок.</b> ${item.lesson}</p>`;
    buttons = `<button class="btn" data-act="prev"${ply ? '' : ' disabled'}>Назад</button>` + (!end ? '<button class="btn main" data-act="next">Далі</button>'
      : item.avoid ? '<button class="btn main" data-act="close">До списку</button>'
      : `<button class="btn main" data-act="practice" data-id="${item.id}">Потренувати</button>`);
  } else if (end) {
    note += `<p><b>${S.failed ? 'Лінію пройдено з помилками. Вона скоро повториться.' : 'Лінію пройдено без помилок!'}</b></p>` + (item.lesson ? `<p>${item.lesson}</p>` : '');
    buttons = `<button class="btn" data-act="again">Ще раз</button>` + (S.from === 'review' ? '<button class="btn main" data-act="review">Наступна</button>'
      : S.from === 'random' ? `<button class="btn main" data-act="random" data-id="${item.opening.id}">Наступна</button>`
      : '<button class="btn main" data-act="close">До списку</button>');
  } else {
    note ||= `<p>Ви граєте за ${item.opening.side === 'w' ? 'білих. Зробіть перший хід.' : 'чорних.'}</p>`;
    buttons = `<button class="btn" data-act="hint"${myTurn() && !S.missed && !S.shown ? '' : ' disabled'}>Підказка</button>`;
  }
  // Назва лінії видала б хід суперника, тож у випадкових і повтореннях показуємо її лише в кінці.
  const title = mode === 'practice' && S.from !== 'list' && !end ? item.opening.name : item.name;
  const active = document.activeElement?.dataset || {}, { act, id } = active;
  $('view').innerHTML = `<div class="top"><button class="back" data-act="close" aria-label="Назад до списку">‹</button>
    <div><h1>${title}</h1><span class="muted">${mode === 'study' ? 'Вивчення' : 'Практика'}, хід ${Math.ceil(ply / 2)} з ${Math.ceil(len / 2)}</span></div></div>
    <div class="board" role="group" aria-label="Шахівниця">${board()}</div>
    <div class="note">${note}</div><div class="btns">${buttons}</div>`;
  if (act) $('view').querySelector(`[data-act="${act}"]${id ? `[data-id="${id}"]` : ''}`)?.focus({ preventScroll: true });
  const text = $('view').querySelector('.note').textContent;
  if ($('live').textContent !== text) $('live').textContent = text;
}

// --- Дії ---
const ACTIONS = {
  tab: showTab,
  close: () => showTab(tab),
  study: id => open(id, 'study'),
  practice: id => open(id, 'practice'),
  again: () => open(S.item.id, 'practice', S.from),
  random: id => {
    const ids = OPENINGS.find(o => o.id === id).lines.map(l => l.id).filter(l => l !== S?.item.id);
    open(Srs.pick(progress, ids), 'practice', 'random');
  },
  review: () => {
    const [id] = dueNow(S?.item.id);
    if (id) open(id, 'practice', 'review'); else showTab('review');
  },
  next: () => { if (!finished()) S.ply++; draw(); },
  prev: () => { if (S.ply) S.ply--; draw(); },
  hint: () => {
    const [san, why] = S.item.moves[S.ply];
    S.note = `<p>Підказка: <b>${san}</b>. ${why}</p>`;
    miss(); draw();
  },
  sq: id => tap(+id),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) ACTIONS[b.dataset.act](b.dataset.id);
});
document.addEventListener('keydown', e => {
  if (S?.mode !== 'study') return;
  if (e.key === 'ArrowRight') ACTIONS.next();
  if (e.key === 'ArrowLeft') ACTIONS.prev();
});

tg?.ready(); tg?.expand();
tg?.BackButton?.onClick(() => showTab(tab));
load().then(p => { progress = p; showTab('study'); }).catch(() => {
  $('view').innerHTML = '<h1>Не вдалося завантажити прогрес</h1><p>Щоб не затерти збережене, тренажер не починає з нуля. Перевірте з’єднання та спробуйте ще раз.</p><button class="btn main" onclick="location.reload()">Спробувати ще раз</button>';
});
