import { describe, expect, test } from 'vitest'
import farawayConfig from '../../games/faraway.json'
import {
  categoryLines,
  type Game,
  normalizeGame,
  parseCategoryLines,
  parseValue,
  playerTotal,
  standings,
  type Values,
} from './scoring'

function game(cfg: unknown): Game {
  const { game, errors } = normalizeGame(cfg)
  if (!game) throw new Error(errors.join(' '))
  return game
}

const faraway = game(farawayConfig)
const ranks = (rows: { rank: number }[]) => rows.map((r) => r.rank)

test('parseValue', () => {
  expect(parseValue('12')).toBe(12)
  expect(parseValue(' 1,5 ')).toBe(1.5)
  expect(parseValue('-3')).toBe(-3)
  expect(parseValue('')).toBeNull()
  expect(parseValue('-')).toBeNull()
  expect(parseValue('abc')).toBeNull()
})

test('faraway: 8 region cards + sanctuaries, highest wins, lowest card sum breaks ties', () => {
  expect(faraway.categories).toHaveLength(9)
  expect(faraway.categories[0]?.label).toBe('Card 8')
  expect(faraway.winner).toBe('highest')
  expect(faraway.tiebreaker?.winner).toBe('lowest')
})

test('playerTotal sums with multipliers', () => {
  const g = game({
    name: 'X',
    categories: [{ label: 'A' }, { label: 'B', multiplier: 3 }, { label: 'C', multiplier: -1 }],
  })
  expect(playerTotal(g, { a: '2', b: '4', c: '5' })).toBe(2 + 12 - 5)
  expect(playerTotal(g, {})).toBe(0)
})

describe('standings', () => {
  test('a tiebreaker decides equal totals, a missing tiebreak value ranks behind', () => {
    const scores: Values[] = [{ r8: '10', r7: '5' }, { r8: '15' }, { r8: '20' }, { r8: '1' }]
    expect(ranks(standings(faraway, scores, ['200', '150', '', '']))).toEqual([3, 2, 1, 4])
  })

  test('a full tie shares the rank', () => {
    const scores = [{ r8: '5' }, { r8: '5' }, { r8: '3' }]
    expect(ranks(standings(faraway, scores, ['10', '10', '']))).toEqual([1, 1, 3])
  })

  test('lowest-wins games', () => {
    const golf = game({ name: 'Golf', winner: 'lowest', categories: [{ label: 'Hole 1' }] })
    expect(ranks(standings(golf, [{ 'hole-1': '5' }, { 'hole-1': '3' }]))).toEqual([2, 1])
  })
})

test('normalizeGame reports errors and dedupes ids', () => {
  expect(normalizeGame({}).errors.length).toBeGreaterThan(0)
  expect(normalizeGame({ name: 'X', categories: [] }).errors.length).toBeGreaterThan(0)
  const g = game({ name: 'X', categories: [{ label: 'A' }, { label: 'A' }] })
  expect(g.categories.map((c) => c.id)).toEqual(['a', 'a-2'])
})

test('category line format round-trips', () => {
  const lines = 'Gold; 3; per coin\nPenalties; -1\nRound 1'
  const cats = parseCategoryLines(lines)
  expect(cats).toEqual([
    { label: 'Gold', multiplier: 3, hint: 'per coin' },
    { label: 'Penalties', multiplier: -1 },
    { label: 'Round 1' },
  ])
  expect(categoryLines(cats)).toBe(lines)
})

test('invalid tiebreaker winner is rejected, omitted defaults to highest', () => {
  const base = { name: 'X', categories: [{ label: 'A' }] }
  expect(
    normalizeGame({ ...base, tiebreaker: { label: 'T', winner: 'lowset' } }).errors.length,
  ).toBeGreaterThan(0)
  expect(game({ ...base, tiebreaker: { label: 'T' } }).tiebreaker?.winner).toBe('highest')
})

test('invalid factor in category line is rejected', () => {
  const cats = parseCategoryLines('Gold; abc')
  expect(normalizeGame({ name: 'X', categories: cats }).errors.length).toBeGreaterThan(0)
  expect(parseCategoryLines('Gold; ; per coin')).toEqual([{ label: 'Gold', hint: 'per coin' }])
})
