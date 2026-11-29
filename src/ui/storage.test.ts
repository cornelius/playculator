import { describe, expect, test } from 'vitest'
import { readState, storageKey } from './storage'

describe('readState', () => {
  test('reads a valid state', () => {
    const stored = {
      lastPlayers: ['Ann', 'Bo'],
      sessions: {
        faraway: { players: ['Ann', 'Bo'], scores: [{ r8: '3' }, {}], tiebreaks: ['', ''] },
      },
      customGames: [{ name: 'Mine', categories: [{ label: 'A' }] }],
    }
    const state = readState(JSON.stringify(stored))
    expect(state.lastPlayers).toEqual(['Ann', 'Bo'])
    expect(state.sessions.faraway?.scores[0]?.r8).toBe('3')
    expect(state.customGames).toHaveLength(1)
  })

  test('drops a session that fails a check and keeps the others', () => {
    const stored = {
      sessions: {
        good: { players: ['A'], scores: [{}], tiebreaks: [''] },
        bad: { players: ['A'], scores: [{ x: 3 }], tiebreaks: [''] },
      },
    }
    expect(Object.keys(readState(JSON.stringify(stored)).sessions)).toEqual(['good'])
  })

  test('keeps the valid rounds of a session history', () => {
    const round = {
      id: 'a',
      finished: '2026-11-29T10:00:00.000Z',
      players: ['A'],
      scores: [{}],
      tiebreaks: [''],
    }
    const stored = {
      sessions: {
        g: {
          players: ['A'],
          scores: [{}],
          tiebreaks: [''],
          history: [round, { ...round, id: 'b', finished: 'yesterday' }, { ...round, id: 3 }],
        },
      },
    }
    expect(readState(JSON.stringify(stored)).sessions.g?.history?.map((r) => r.id)).toEqual(['a'])
  })

  test('falls back to an empty state on anything else', () => {
    for (const raw of [null, '', 'not json', '42', '[]']) {
      expect(readState(raw)).toMatchObject({ lastPlayers: [], customGames: [] })
    }
  })

  test('game ids are ordinary keys', () => {
    const stored = { sessions: { constructor: { players: ['A'], scores: [{}], tiebreaks: [''] } } }
    const { sessions } = readState(JSON.stringify(stored))
    expect(Object.keys(sessions)).toEqual(['constructor'])
    expect(Object.values(sessions)[0]?.players).toEqual(['A'])
  })
})

test('a PR preview stores under its own key', () => {
  expect(storageKey('/playculator/')).toBe('playculator:v1')
  expect(storageKey('/playculator/pr-preview/pr-7/')).toBe('playculator:v1:preview:pr-7')
})
