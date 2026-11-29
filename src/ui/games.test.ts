import { expect, test } from 'vitest'
import { normalizeGame } from '../core/scoring'
import { builtinConfigs } from './games'

test('every bundled game file is valid', () => {
  const entries = Object.entries(builtinConfigs)
  expect(entries.length).toBeGreaterThan(0)
  for (const [path, cfg] of entries) expect(normalizeGame(cfg).errors, path).toEqual([])
})
