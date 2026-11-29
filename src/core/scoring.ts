export type Winner = 'highest' | 'lowest'

export interface Category {
  id: string
  label: string
  hint: string
  multiplier: number
  allowNegative: boolean
}

export interface Tiebreaker {
  label: string
  hint: string
  winner: Winner
}

export interface Game {
  id: string
  name: string
  description: string
  minPlayers: number
  maxPlayers: number
  defaultPlayers: number
  winner: Winner
  categories: Category[]
  tiebreaker: Tiebreaker | null
}

/** Raw input per category id, as typed. */
export type Values = Record<string, string>

export interface Standing {
  index: number
  total: number
  tiebreak: number | null
  rank: number
}

/** A category as written in a game file or the editor, before normalizing. */
export interface CategoryConfig {
  id?: string
  label: string
  hint?: string
  multiplier?: number | string
  allowNegative?: boolean
}

/**
 * Parses a user-entered value. Accepts integers and decimals with "," or ".".
 * Returns null for empty or invalid input.
 */
export function parseValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const s = String(raw).trim().replace(',', '.')
  if (s === '' || s === '-' || s === '.') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x'

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Validates and normalizes a game configuration. `game` is null when there are errors. */
export function normalizeGame(cfg: unknown): { game: Game | null; errors: string[] } {
  const errors: string[] = []
  if (!isObject(cfg)) return { game: null, errors: ['Configuration must be an object.'] }

  const name = text(cfg.name)
  if (!name) errors.push('Name is missing.')

  const int = (v: unknown, fallback: number) => (Number.isInteger(v) ? (v as number) : fallback)
  const minPlayers = int(cfg.minPlayers, 1)
  const maxPlayers = int(cfg.maxPlayers, 8)
  if (minPlayers < 1) errors.push('minPlayers must be at least 1.')
  if (maxPlayers < minPlayers) errors.push('maxPlayers must be at least minPlayers.')
  if (maxPlayers > 20) errors.push('maxPlayers must be at most 20.')
  const defaultPlayers = Math.min(
    Math.max(int(cfg.defaultPlayers, minPlayers), minPlayers),
    maxPlayers,
  )

  if (cfg.winner !== undefined && cfg.winner !== 'lowest' && cfg.winner !== 'highest') {
    errors.push('winner must be "highest" or "lowest".')
  }
  const winner: Winner = cfg.winner === 'lowest' ? 'lowest' : 'highest'

  const categories: Category[] = []
  const ids = new Set<string>()
  if (!Array.isArray(cfg.categories) || cfg.categories.length === 0) {
    errors.push('At least one category is required.')
  } else {
    cfg.categories.forEach((c: unknown, i) => {
      if (!isObject(c) || !text(c.label)) {
        errors.push(`Category ${i + 1}: label is missing.`)
        return
      }
      const label = text(c.label)
      let id = text(c.id) || slug(label)
      const base = id
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`
      ids.add(id)
      const multiplier = c.multiplier === undefined ? 1 : Number(c.multiplier)
      const validMultiplier = Number.isFinite(multiplier) && multiplier !== 0
      if (!validMultiplier) {
        errors.push(`Category "${label}": multiplier must be a non-zero number.`)
      }
      categories.push({
        id,
        label,
        hint: typeof c.hint === 'string' ? c.hint : '',
        multiplier: validMultiplier ? multiplier : 1,
        allowNegative: c.allowNegative === true,
      })
    })
  }

  let tiebreaker: Tiebreaker | null = null
  if (cfg.tiebreaker) {
    const tb = isObject(cfg.tiebreaker) ? cfg.tiebreaker : {}
    if (!text(tb.label)) {
      errors.push('tiebreaker.label is missing.')
    } else {
      if (tb.winner !== undefined && tb.winner !== 'lowest' && tb.winner !== 'highest') {
        errors.push('tiebreaker.winner must be "highest" or "lowest".')
      }
      tiebreaker = {
        label: text(tb.label),
        hint: typeof tb.hint === 'string' ? tb.hint : '',
        winner: tb.winner === 'lowest' ? 'lowest' : 'highest',
      }
    }
  }

  if (errors.length) return { game: null, errors }
  return {
    errors,
    game: {
      id: text(cfg.id) ? slug(text(cfg.id)) : slug(name),
      name,
      description: typeof cfg.description === 'string' ? cfg.description : '',
      minPlayers,
      maxPlayers,
      defaultPlayers,
      winner,
      categories,
      tiebreaker,
    },
  }
}

/** Points contributed by one category for a raw input value. */
export function categoryPoints(category: Category, raw: unknown): number {
  const v = parseValue(raw)
  return v === null ? 0 : v * category.multiplier
}

/** Rounds away floating point noise such as 0.1 + 0.2. */
const clean = (n: number) => Math.round(n * 1e6) / 1e6

export function playerTotal(game: Game, values: Values = {}): number {
  return clean(game.categories.reduce((sum, c) => sum + categoryPoints(c, values[c.id]), 0))
}

export function hasAnyValue(game: Game, values: Values = {}): boolean {
  return game.categories.some((c) => parseValue(values[c.id]) !== null)
}

/**
 * Standings in player order. Ranks are 1-based and tied players share a rank.
 * Players without a tiebreak value rank behind those with one.
 */
export function standings(game: Game, scores: Values[], tiebreaks: string[] = []): Standing[] {
  const rows: Standing[] = scores.map((values, index) => ({
    index,
    total: playerTotal(game, values),
    tiebreak: game.tiebreaker ? parseValue(tiebreaks[index]) : null,
    rank: 0,
  }))

  const dir = game.winner === 'lowest' ? 1 : -1
  const tbDir = game.tiebreaker?.winner === 'lowest' ? 1 : -1

  const compare = (a: Standing, b: Standing): number => {
    if (a.total !== b.total) return dir * (a.total - b.total)
    if (game.tiebreaker) {
      if (a.tiebreak === null && b.tiebreak === null) return 0
      if (a.tiebreak === null) return 1
      if (b.tiebreak === null) return -1
      if (a.tiebreak !== b.tiebreak) return tbDir * (a.tiebreak - b.tiebreak)
    }
    return 0
  }

  const sorted = [...rows].sort((a, b) => compare(a, b) || a.index - b.index)
  sorted.forEach((row, i) => {
    const prev = sorted[i - 1]
    row.rank = prev && compare(prev, row) === 0 ? prev.rank : i + 1
  })
  return rows
}

/**
 * Parses the line format of the game editor:
 *   "Label"            multiplier 1
 *   "Label; 3"         multiplier 3
 *   "Label; -1"        subtracts
 *   "Label; 1; hint"
 * An invalid factor is kept as written, so that normalizeGame rejects it.
 */
export function parseCategoryLines(input: string): CategoryConfig[] {
  return input
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = '', mult = '', ...hint] = line.split(';').map((p) => p.trim())
      const cat: CategoryConfig = { label }
      const m = parseValue(mult)
      if (m !== null && m !== 1) cat.multiplier = m
      else if (m === null && mult) cat.multiplier = mult
      if (hint.join(';')) cat.hint = hint.join('; ')
      return cat
    })
}

/** Inverse of parseCategoryLines. */
export function categoryLines(categories: CategoryConfig[]): string {
  return categories
    .map((c) => {
      const parts = [c.label]
      const m = c.multiplier ?? 1
      if (m !== 1 || c.hint) parts.push(String(m))
      if (c.hint) parts.push(c.hint)
      return parts.join('; ')
    })
    .join('\n')
}
