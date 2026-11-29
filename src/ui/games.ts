import { type Game, normalizeGame } from '../core/scoring'

/** Every file in games/ ships with the app. */
const files = import.meta.glob<unknown>('../../games/*.json', { eager: true, import: 'default' })

export function builtinGames(): Game[] {
  return Object.entries(files).flatMap(([path, cfg]) => {
    const { game, errors } = normalizeGame(cfg)
    if (!game) {
      console.warn(`Invalid game configuration ${path}`, errors)
      return []
    }
    return [game]
  })
}

export const builtinConfigs = files
