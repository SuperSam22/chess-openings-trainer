// Інтервальне повторення. Запис лінії: box — рівень, due — день повторення, runs — проходжень, good/total — ходи.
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

  return { fresh, today, record, status, due };
})();
