// Pure scoring logic – no DOM access, so it can be tested in Node.

/**
 * Parse a user-entered value. Accepts integers and decimals with "," or ".".
 * Returns null for empty / invalid input.
 */
export function parseValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const s = String(raw).trim().replace(',', '.');
  if (s === '' || s === '-' || s === '.') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const slug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x';

/**
 * Validate and normalize a game configuration.
 * Returns { game, errors }. `game` is null when there are errors.
 */
export function normalizeGame(cfg) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    return { game: null, errors: ['Configuration must be an object.'] };
  }
  const name = typeof cfg.name === 'string' ? cfg.name.trim() : '';
  if (!name) errors.push('Name is missing.');

  const minPlayers = Number.isInteger(cfg.minPlayers) ? cfg.minPlayers : 1;
  const maxPlayers = Number.isInteger(cfg.maxPlayers) ? cfg.maxPlayers : 8;
  if (minPlayers < 1) errors.push('minPlayers must be at least 1.');
  if (maxPlayers < minPlayers) errors.push('maxPlayers must be ≥ minPlayers.');
  if (maxPlayers > 20) errors.push('maxPlayers must be at most 20.');
  let defaultPlayers = Number.isInteger(cfg.defaultPlayers) ? cfg.defaultPlayers : minPlayers;
  defaultPlayers = Math.min(Math.max(defaultPlayers, minPlayers), maxPlayers);

  const winner = cfg.winner === 'lowest' ? 'lowest' : 'highest';
  if (cfg.winner !== undefined && cfg.winner !== 'lowest' && cfg.winner !== 'highest') {
    errors.push('winner must be "highest" or "lowest".');
  }

  const categories = [];
  const ids = new Set();
  if (!Array.isArray(cfg.categories) || cfg.categories.length === 0) {
    errors.push('At least one category is required.');
  } else {
    cfg.categories.forEach((c, i) => {
      if (!c || typeof c.label !== 'string' || !c.label.trim()) {
        errors.push(`Category ${i + 1}: label is missing.`);
        return;
      }
      let id = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : slug(c.label);
      const base = id;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      ids.add(id);
      const multiplier = c.multiplier === undefined ? 1 : Number(c.multiplier);
      if (!Number.isFinite(multiplier) || multiplier === 0) {
        errors.push(`Category "${c.label}": multiplier must be a number ≠ 0.`);
      }
      categories.push({
        id,
        label: c.label.trim(),
        hint: typeof c.hint === 'string' ? c.hint : '',
        multiplier: Number.isFinite(multiplier) && multiplier !== 0 ? multiplier : 1,
        allowNegative: c.allowNegative === true,
      });
    });
  }

  let tiebreaker = null;
  if (cfg.tiebreaker) {
    if (typeof cfg.tiebreaker.label !== 'string' || !cfg.tiebreaker.label.trim()) {
      errors.push('tiebreaker.label is missing.');
    } else {
      const tbWinner = cfg.tiebreaker.winner;
      if (tbWinner !== undefined && tbWinner !== 'lowest' && tbWinner !== 'highest') {
        errors.push('tiebreaker.winner must be "highest" or "lowest".');
      }
      tiebreaker = {
        label: cfg.tiebreaker.label.trim(),
        hint: typeof cfg.tiebreaker.hint === 'string' ? cfg.tiebreaker.hint : '',
        winner: cfg.tiebreaker.winner === 'lowest' ? 'lowest' : 'highest',
      };
    }
  }

  if (errors.length) return { game: null, errors };
  return {
    errors,
    game: {
      id: typeof cfg.id === 'string' && cfg.id.trim() ? slug(cfg.id) : slug(name),
      name,
      description: typeof cfg.description === 'string' ? cfg.description : '',
      minPlayers,
      maxPlayers,
      defaultPlayers,
      winner,
      categories,
      tiebreaker,
    },
  };
}

/** Points contributed by one category for a raw input value. */
export function categoryPoints(category, raw) {
  const v = parseValue(raw);
  if (v === null) return 0;
  return v * category.multiplier;
}

/** Round away floating point noise (e.g. 0.1 + 0.2). */
const clean = (n) => Math.round(n * 1e6) / 1e6;

/** Total for one player. `values` maps category id → raw input. */
export function playerTotal(game, values = {}) {
  return clean(game.categories.reduce((sum, c) => sum + categoryPoints(c, values[c.id]), 0));
}

/** Whether a player has any category value entered. */
export function hasAnyValue(game, values = {}) {
  return game.categories.some((c) => parseValue(values[c.id]) !== null);
}

/**
 * Compute standings.
 * @param game normalized game
 * @param scores array (per player) of { [categoryId]: raw }
 * @param tiebreaks array (per player) of raw tiebreaker values
 * @returns array in player order: { index, total, tiebreak, rank }
 *          rank is 1-based; tied players share a rank.
 */
export function standings(game, scores, tiebreaks = []) {
  const rows = scores.map((values, index) => ({
    index,
    total: playerTotal(game, values),
    tiebreak: game.tiebreaker ? parseValue(tiebreaks[index]) : null,
  }));

  const dir = game.winner === 'lowest' ? 1 : -1;
  const tbDir = game.tiebreaker && game.tiebreaker.winner === 'lowest' ? 1 : -1;

  const compare = (a, b) => {
    if (a.total !== b.total) return dir * (a.total - b.total);
    if (game.tiebreaker) {
      // Players without a tiebreak value rank behind those with one.
      if (a.tiebreak === null && b.tiebreak === null) return 0;
      if (a.tiebreak === null) return 1;
      if (b.tiebreak === null) return -1;
      if (a.tiebreak !== b.tiebreak) return tbDir * (a.tiebreak - b.tiebreak);
    }
    return 0;
  };

  const sorted = [...rows].sort((a, b) => compare(a, b) || a.index - b.index);
  sorted.forEach((row, i) => {
    row.rank = i > 0 && compare(sorted[i - 1], row) === 0 ? sorted[i - 1].rank : i + 1;
  });
  return rows;
}

/**
 * Parse the simple line format used in the game editor:
 *   "Label"            → multiplier 1
 *   "Label; 3"         → multiplier 3
 *   "Label; -1"        → subtracts
 *   "Label; 1; hint"
 */
export function parseCategoryLines(text) {
  return String(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, mult, ...hint] = line.split(';').map((p) => p.trim());
      const cat = { label };
      const m = parseValue(mult);
      if (m !== null && m !== 1) cat.multiplier = m;
      // Keep an invalid factor as-is so normalizeGame rejects it instead of defaulting to 1.
      else if (m === null && mult) cat.multiplier = mult;
      if (hint.length && hint.join(';')) cat.hint = hint.join('; ');
      return cat;
    });
}

/** Inverse of parseCategoryLines. */
export function categoryLines(categories) {
  return categories
    .map((c) => {
      const parts = [c.label];
      const m = c.multiplier ?? 1;
      if (m !== 1 || c.hint) parts.push(String(m));
      if (c.hint) parts.push(c.hint);
      return parts.join('; ');
    })
    .join('\n');
}
