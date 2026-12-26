// Правила шахів. Поле 0 = a8, 63 = h1. Великі літери — білі, малі — чорні.
const Chess = (() => {
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const line = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIRS = {
    n: [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]],
    b: diag, r: line, q: [...diag, ...line], k: [...diag, ...line],
  };
  // Хід з цього поля або на нього скасовує право на рокіровку.
  const RIGHTS = { 60: 'KQ', 56: 'Q', 63: 'K', 4: 'kq', 0: 'q', 7: 'k' };

  const isWhite = p => p !== '.' && p < 'a';
  const own = (p, white) => p !== '.' && isWhite(p) === white;
  const name = s => 'abcdefgh'[s & 7] + (8 - (s >> 3));
  const start = () => ({
    b: [...'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR'], white: true, castle: 'KQkq', ep: -1,
  });

  function reach(b, s, kind) {
    const out = [];
    for (const [dr, dc] of DIRS[kind]) {
      let r = (s >> 3) + dr, c = (s & 7) + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        out.push(r * 8 + c);
        if (b[r * 8 + c] !== '.' || kind === 'n' || kind === 'k') break;
        r += dr; c += dc;
      }
    }
    return out;
  }

  function attacked(b, s, byWhite) {
    for (const kind in DIRS) {
      const p = byWhite ? kind.toUpperCase() : kind;
      if (reach(b, s, kind).some(t => b[t] === p)) return true;
    }
    const r = (s >> 3) + (byWhite ? 1 : -1);
    return r >= 0 && r < 8 && [-1, 1].some(d => {
      const c = (s & 7) + d;
      return c >= 0 && c < 8 && b[r * 8 + c] === (byWhite ? 'P' : 'p');
    });
  }

  const inCheck = (pos, white = pos.white) => attacked(pos.b, pos.b.indexOf(white ? 'K' : 'k'), !white);

  function make(pos, m) {
    const b = [...pos.b], p = b[m.from], pawn = p.toLowerCase() === 'p';
    b[m.to] = m.promo ? (pos.white ? m.promo.toUpperCase() : m.promo) : p;
    b[m.from] = '.';
    if (pawn && m.to === pos.ep) b[m.to + (pos.white ? 8 : -8)] = '.';
    if (p.toLowerCase() === 'k' && Math.abs(m.to - m.from) === 2) {
      const short = m.to > m.from;
      b[(m.from + m.to) / 2] = b[short ? m.to + 1 : m.to - 2];
      b[short ? m.to + 1 : m.to - 2] = '.';
    }
    const lost = (RIGHTS[m.from] || '') + (RIGHTS[m.to] || '');
    return {
      b, white: !pos.white,
      castle: [...pos.castle].filter(c => !lost.includes(c)).join(''),
      ep: pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1,
    };
  }

  function moves(pos) {
    const { b, white } = pos, out = [];
    b.forEach((p, s) => {
      if (!own(p, white)) return;
      const kind = p.toLowerCase();
      if (kind !== 'p') {
        for (const t of reach(b, s, kind)) if (!own(b[t], white)) out.push({ from: s, to: t });
        return;
      }
      const step = white ? -8 : 8, r = s >> 3, targets = [];
      if (b[s + step] === '.') {
        targets.push(s + step);
        if (r === (white ? 6 : 1) && b[s + 2 * step] === '.') targets.push(s + 2 * step);
      }
      for (const d of [-1, 1]) {
        const c = (s & 7) + d, t = s + step + d;
        if (c >= 0 && c < 8 && (own(b[t], !white) || t === pos.ep)) targets.push(t);
      }
      for (const t of targets) {
        if (t < 8 || t > 55) for (const promo of 'qrbn') out.push({ from: s, to: t, promo });
        else out.push({ from: s, to: t });
      }
    });
    const k = white ? 60 : 4, safe = (...sq) => sq.every(s => !attacked(b, s, !white));
    if (pos.castle.includes(white ? 'K' : 'k') && b[k + 1] === '.' && b[k + 2] === '.' && safe(k, k + 1))
      out.push({ from: k, to: k + 2 });
    if (pos.castle.includes(white ? 'Q' : 'q') && b[k - 1] === '.' && b[k - 2] === '.' && b[k - 3] === '.' && safe(k, k - 1))
      out.push({ from: k, to: k - 2 });
    return out.filter(m => !inCheck(make(pos, m), white));
  }

  function san(pos, m) {
    const kind = pos.b[m.from].toLowerCase();
    const takes = pos.b[m.to] !== '.' || (kind === 'p' && m.to === pos.ep);
    let s;
    if (kind === 'k' && Math.abs(m.to - m.from) === 2) s = m.to > m.from ? 'O-O' : 'O-O-O';
    else if (kind === 'p') s = (takes ? name(m.from)[0] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
    else {
      const twins = moves(pos).filter(x => x.to === m.to && x.from !== m.from && pos.b[x.from] === pos.b[m.from]);
      let from = '';
      if (twins.length) {
        if (twins.every(x => (x.from & 7) !== (m.from & 7))) from = name(m.from)[0];
        else if (twins.every(x => x.from >> 3 !== m.from >> 3)) from = name(m.from)[1];
        else from = name(m.from);
      }
      s = kind.toUpperCase() + from + (takes ? 'x' : '') + name(m.to);
    }
    const next = make(pos, m);
    return s + (inCheck(next) ? (moves(next).length ? '+' : '#') : '');
  }

  // Програє список ходів; кидає помилку на неможливому.
  function replay(sans) {
    const pos = [start()], mv = [];
    for (const s of sans) {
      const p = pos[pos.length - 1], m = moves(p).find(x => san(p, x) === s);
      if (!m) throw new Error(`Неможливий хід ${s} після ${sans.slice(0, mv.length).join(' ')}`);
      mv.push(m); pos.push(make(p, m));
    }
    return { pos, mv };
  }

  return { start, moves, make, san, replay, name, isWhite };
})();
