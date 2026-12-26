// Інтервальне повторення. Запис лінії: box — рівень, due — день повторення, runs — проходжень, good/total — ходи,
// weak — { півхід: скільки разів поспіль треба зіграти правильно, щоб хід перестав бути слабким }.
const Srs = (() => {
  const DAYS = [0, 1, 3, 7, 16, 35];
  const fresh = () => ({ box: 0, due: 0, runs: 0, good: 0, total: 0 });
  // Номер місцевого календарного дня.
  const today = (d = new Date()) => Math.floor((d - d.getTimezoneOffset() * 60000) / 864e5);

  function record(r, clean, day) {
    r.runs++;
    if (!clean) { r.box = 0; r.due = day; }
    else if (r.due <= day) { // повтор до строку не підвищує рівень
      r.box = Math.min(r.box + 1, DAYS.length - 1);
      r.due = day + DAYS[r.box];
    }
  }

  const status = r => !r || !r.runs ? 'new' : r.box >= 3 ? 'known' : 'learning';

  // Лінії, які час повторити: найслабші першими; щойно пройдена — в кінці.
  const due = (progress, ids, day, last) => ids
    .filter(id => progress[id]?.runs && progress[id].due <= day)
    .sort((a, b) => (a === last) - (b === last) || progress[a].box - progress[b].box || progress[a].due - progress[b].due);

  // Випадковий вибір, у якому слабкі й нові лінії випадають частіше.
  function pick(progress, ids, rnd = Math.random()) {
    const w = ids.map(id => progress[id]?.runs ? 5 - Math.min(progress[id].box, 4) : 4);
    let x = rnd * w.reduce((a, b) => a + b, 0);
    return ids[w.findIndex(v => (x -= v) < 0)];
  }

  function mark(r, ply, ok) {
    const n = (r.weak?.[ply] || 0) + (ok ? -1 : 2);
    if (n > 0) (r.weak ??= {})[ply] = Math.min(n, 4);
    else if (r.weak) delete r.weak[ply];
  }

  return { fresh, today, record, status, due, pick, mark };
})();
