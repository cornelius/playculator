import { afterEach, beforeEach, expect, test } from 'vitest'
import page from '../../index.html?raw'
import { start } from './app'

const body = (page.match(/<body>([\s\S]*)<\/body>/)?.[1] ?? '').replace(
  /<script[\s\S]*?<\/script>/g,
  '',
)

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector)
  if (!found) throw new Error(`no ${selector}`)
  return found
}

function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function go(hash: string) {
  location.hash = hash
  window.dispatchEvent(new Event('hashchange'))
}

let stop = () => {}

beforeEach(() => {
  localStorage.clear()
  location.hash = ''
  document.body.innerHTML = body
})

afterEach(() => stop())

test('home lists the bundled games', () => {
  stop = start()
  expect(el('.game-list').textContent).toContain('Faraway')
  expect(el('.game-list').textContent).toContain('2 to 6 players')
})

test('a game of Faraway: set up players, enter scores, see the winner', () => {
  stop = start()
  go('#/play/faraway')
  expect(location.hash).toBe('#/setup/faraway')
  go('#/setup/faraway')

  const names = document.querySelectorAll<HTMLInputElement>('.player-fields input')
  expect(names).toHaveLength(2)
  type(names[0] as HTMLInputElement, 'Ann')
  type(names[1] as HTMLInputElement, 'Bo')
  el<HTMLFormElement>('form.setup').requestSubmit()
  expect(location.hash).toBe('#/play/faraway')
  go('#/play/faraway')

  const inputs = document.querySelectorAll<HTMLInputElement>('tbody .score-input')
  type(inputs[0] as HTMLInputElement, '12') // Card 8, Ann
  type(inputs[1] as HTMLInputElement, '7') // Card 8, Bo
  type(inputs[3] as HTMLInputElement, '9') // Card 7, Bo

  const pad = (key: string) => el(`.keypad [data-key="${key}"]`).classList.contains('unused')
  ;(inputs[0] as HTMLInputElement).dispatchEvent(new FocusEvent('focus'))
  expect([pad('sign'), pad('dec'), pad('7')]).toEqual([true, true, false])

  const totals = [...document.querySelectorAll('.total-row .total')].map((c) => c.textContent)
  expect(totals).toEqual(['12', '16'])
  expect(el('th.player.leader .player-name').textContent).toBe('Bo')
  const marks = [...document.querySelectorAll('.player-rank')].map((c) => c.textContent)
  expect(marks).toEqual(['2.', '\u{1f3c6}'])
  expect(document.querySelector('.rank-row, .results')).toBeNull()

  const stored = JSON.parse(localStorage.getItem('playculator:v1') ?? '{}')
  expect(stored.sessions.faraway.scores).toEqual([{ r8: '12' }, { r8: '7', r7: '9' }])
})

test('new games are suggested through the issue form, not made in the app', () => {
  stop = start()
  const link = el<HTMLAnchorElement>('a[href$="issues/new?template=new-game.yml"]')
  expect(link.textContent).toContain('Suggest a game')
  expect(document.querySelector('a[href^="#/edit"]')).toBeNull()
})

function playFaraway(scores: string[][]) {
  localStorage.setItem(
    'playculator:v1',
    JSON.stringify({
      sessions: {
        faraway: {
          players: ['Ann', 'Bo'],
          scores: scores.map((s) => Object.fromEntries(s.map((v, i) => [`r${8 - i}`, v]))),
          tiebreaks: ['', ''],
        },
      },
    }),
  )
  location.hash = '#/play/faraway'
  stop = start()
}

const button = (label: string) => {
  const found = [...document.querySelectorAll('button')].find((b) => b.textContent === label)
  if (!found) throw new Error(`no button ${label}`)
  return found
}

const scoreInputs = () => [...document.querySelectorAll<HTMLInputElement>('tbody .score-input')]

test('a new round keeps the finished one in the history', () => {
  playFaraway([[], []])
  expect(button('New round').disabled).toBe(true)
  type(scoreInputs()[0] as HTMLInputElement, '5')
  expect(button('New round').disabled).toBe(false)

  button('New round').click()
  expect(scoreInputs().every((i) => i.value === '')).toBe(true)
  expect(el('.rounds').textContent).toContain('Ann 5')
  expect(el('.rounds').textContent).toContain('Bo 0')
})

test('an earlier round opens read-only and can be edited', () => {
  playFaraway([['12'], ['7', '9']])
  button('New round').click()
  go(el<HTMLAnchorElement>('.round-card').getAttribute('href') ?? '')

  expect(scoreInputs()).toHaveLength(0)
  expect(el('.score-value').textContent).toBe('12')
  button('Edit').click()
  type(scoreInputs()[0] as HTMLInputElement, '20')
  button('Done').click()

  expect(scoreInputs()).toHaveLength(0)
  expect(el('.total-row .total.leader').textContent).toBe('20')
  const stored = JSON.parse(localStorage.getItem('playculator:v1') ?? '{}')
  expect(stored.sessions.faraway.history[0].scores[0]).toEqual({ r8: '20' })
})

test('a deleted round can be brought back', () => {
  playFaraway([['12'], ['7']])
  button('New round').click()
  go(el<HTMLAnchorElement>('.round-card').getAttribute('href') ?? '')
  button('Delete round').click()
  go('#/play/faraway')
  expect(document.querySelector('.rounds')).toBeNull()

  el<HTMLButtonElement>('.toast-action').click()
  expect(el('.rounds').textContent).toContain('Ann 12')
})
