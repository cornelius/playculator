import type { Values } from '../core/scoring'

export interface Session {
  players: string[]
  scores: Values[]
  tiebreaks: string[]
}

export interface State {
  lastPlayers: string[]
  /** Keyed by game id. */
  sessions: Record<string, Session>
  /** As written by the editor; normalized on use. */
  customGames: Record<string, unknown>[]
}

/** The pull request number when running as a PR preview (ADR 003 [deployment]). */
export function previewNumber(pathname: string): string | null {
  return pathname.match(/\/pr-preview\/pr-(\d+)\//)?.[1] ?? null
}

export function storageKey(pathname: string): string {
  const pr = previewNumber(pathname)
  return pr ? `playculator:v1:preview:pr-${pr}` : 'playculator:v1'
}

/**
 * Objects keyed by user-controlled ids (game ids, category ids) have no prototype,
 * so an id like "constructor" or "__proto__" is an ordinary key.
 */
export function dict<T>(entries: Record<string, T> = {}): Record<string, T> {
  return Object.assign(Object.create(null) as Record<string, T>, entries)
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((s) => typeof s === 'string')

function readValues(v: unknown): Values | null {
  if (!isObject(v)) return null
  const values = dict<string>()
  for (const [k, raw] of Object.entries(v)) {
    if (typeof raw !== 'string') return null
    values[k] = raw
  }
  return values
}

function readSession(v: unknown): Session | null {
  if (!isObject(v) || !isStrings(v.players) || !isStrings(v.tiebreaks)) return null
  if (!Array.isArray(v.scores)) return null
  const scores = v.scores.map(readValues)
  if (scores.some((s) => s === null)) return null
  return { players: v.players, scores: scores as Values[], tiebreaks: v.tiebreaks }
}

/** Reads the stored state (ADR 005 [stored state]). Anything that fails a check is dropped. */
export function readState(raw: string | null): State {
  const state: State = { lastPlayers: [], sessions: dict(), customGames: [] }
  let s: unknown
  try {
    s = JSON.parse(raw ?? 'null')
  } catch {
    return state
  }
  if (!isObject(s)) return state
  if (isStrings(s.lastPlayers)) state.lastPlayers = s.lastPlayers
  if (Array.isArray(s.customGames)) state.customGames = s.customGames.filter(isObject)
  if (isObject(s.sessions)) {
    for (const [id, v] of Object.entries(s.sessions)) {
      const session = readSession(v)
      if (session) state.sessions[id] = session
    }
  }
  return state
}

export function load(key: string): State {
  try {
    return readState(localStorage.getItem(key))
  } catch {
    return readState(null)
  }
}

export function save(key: string, state: State): void {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    // Storage can be unavailable, as in some private modes; the app works without it.
  }
}
