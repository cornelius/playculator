import { type Game, hasAnyValue, parseValue, standings, type Values } from '../core/scoring'
import { h, inputOf } from './dom'
import { builtinGames } from './games'
import { GLYPH } from './glyphs'
import { createKeypad, type Keypad } from './keypad'
import {
  dict,
  load,
  previewNumber,
  type Round,
  type Session,
  type State,
  save,
  storageKey,
} from './storage'

const fmt = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const multLabel = (m: number) => (m === 1 ? '' : m === -1 ? GLYPH.minus : `${GLYPH.times}${fmt(m)}`)

const roundDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const playersLabel = (min: number, max: number) =>
  `${min === max ? min : `${min} to ${max}`} players`

/** The form that asks for a game to be added to the bundled ones (ADR 007 [bundled games only]). */
const SUGGEST_FORM = 'issues/new?template=new-game.yml'

/** The text in the burst on the home screen; the style allows one. */
const BURST =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,2 60,30 88,14 72,40 98,50 72,60 88,86 60,70 50,98 40,70 12,86 28,60 2,50 28,40 12,14 40,30"/></svg><span>Score!</span>'

/**
 * Starts the app in a page laid out like index.html: a `#band` header and a
 * `#app` element for the views. Returns a function that stops it.
 */
export function start(doc: Document = document): () => void {
  const query = <T extends Element>(selector: string): T => {
    const found = doc.querySelector<T>(selector)
    if (!found) throw new Error(`no ${selector} element`)
    return found
  }
  const app = query<HTMLElement>('#app')
  const band = query<HTMLElement>('#band')

  const key = storageKey(location.pathname)
  const state: State = load(key)
  const persist = () => save(key, state)
  const games = builtinGames()
  const keypad: Keypad = createKeypad(doc.body)
  const repoUrl = (import.meta.env.VITE_REPO_URL ?? '').replace(/\/+$/, '')
  const hasRepo = /^https:\/\//.test(repoUrl)

  const preview = previewNumber(location.pathname)
  const badge = preview ? previewBadge(preview) : null

  const stickyTop = () =>
    doc.documentElement.style.setProperty(
      '--sticky-top',
      `${band.classList.contains('band-big') ? 0 : band.offsetHeight}px`,
    )
  const resize = new ResizeObserver(stickyTop)
  resize.observe(band)

  window.addEventListener('hashchange', route)
  route()

  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {})
  }

  return () => {
    window.removeEventListener('hashchange', route)
    doc.querySelector('.toast')?.remove()
    resize.disconnect()
  }

  // --- Games ---------------------------------------------------------------

  function findGame(id: string): Game | null {
    return games.find((g) => g.id === id) ?? null
  }

  // --- Chrome --------------------------------------------------------------

  function previewBadge(pr: string): HTMLElement {
    const label = [h('span', { class: 'preview-word' }, 'Preview '), `#${pr}`]
    const note = 'Preview data is stored separately from the live site'
    if (!hasRepo) {
      return h(
        'span',
        { class: 'preview-badge', title: note, 'aria-label': `Preview of pull request #${pr}` },
        label,
      )
    }
    return h(
      'a',
      {
        class: 'preview-badge',
        href: `${repoUrl}/pull/${pr}`,
        target: '_blank',
        rel: 'noopener',
        title: `Open pull request #${pr}. ${note}.`,
        'aria-label': `Preview of pull request #${pr}, open pull request`,
      },
      label,
      ` ${GLYPH.external}`,
    )
  }

  /**
   * Shows a view under a band. The slim band holds a back button and the title and
   * stays at the top; the big one is the home screen's poster.
   */
  function show(view: HTMLElement, title: string, opts: { big?: boolean; back?: boolean } = {}) {
    keypad.hide()
    band.className = opts.big ? 'band band-big' : 'band'
    const name = h(opts.big ? 'div' : 'h1', { class: 'band-title' }, title)
    if (opts.big) {
      const burst = h('div', { class: 'burst' })
      burst.innerHTML = BURST
      band.replaceChildren(
        burst,
        name,
        h('div', { class: 'band-say' }, 'What are we playing tonight?'),
      )
    } else {
      band.replaceChildren(...(opts.back === false ? [] : [backButton()]), name)
    }
    if (badge) band.append(badge)
    stickyTop()
    app.replaceChildren(view)
    window.scrollTo(0, 0)
  }

  function backButton() {
    return h(
      'button',
      {
        type: 'button',
        class: 'chip band-back',
        'aria-label': 'Back',
        onclick: () => {
          if (history.length > 1) history.back()
          else location.hash = '#/'
        },
      },
      GLYPH.back,
    )
  }

  // --- Home ----------------------------------------------------------------

  function renderHome() {
    const list = h(
      'ul',
      { class: 'game-list' },
      games.map((g) => {
        const session = state.sessions[g.id]
        const running = session?.scores.some((v) => hasAnyValue(g, v))
        return h(
          'li',
          {},
          h(
            'a',
            { class: 'game-card', href: `#/play/${encodeURIComponent(g.id)}` },
            h(
              'span',
              { class: 'game-text' },
              h('span', { class: 'game-name' }, g.name),
              h('span', { class: 'game-meta' }, playersLabel(g.minPlayers, g.maxPlayers)),
            ),
            running ? h('span', { class: 'stamp' }, 'Playing') : null,
          ),
        )
      }),
    )

    show(
      h(
        'section',
        { class: 'home' },
        h('h1', {}, 'Choose a game'),
        list,
        hasRepo
          ? h(
              'a',
              {
                class: 'btn btn-block',
                href: `${repoUrl}/${SUGGEST_FORM}`,
                target: '_blank',
                rel: 'noopener',
              },
              `Suggest a game ${GLYPH.external}`,
            )
          : null,
        h(
          'p',
          { class: 'disclaimer' },
          'Unofficial fan-made scoring tool, not affiliated with or endorsed by any game publisher. ' +
            'Game names are trademarks of their respective owners and are used only to identify ' +
            'the game a score sheet is meant for.',
        ),
      ),
      'Playculator',
      { big: true },
    )
  }

  // --- Player setup --------------------------------------------------------

  function renderSetup(game: Game) {
    const session = state.sessions[game.id]
    const initial = session ? session.players : state.lastPlayers
    let count = Math.min(
      Math.max(
        session ? session.players.length : initial.length || game.defaultPlayers,
        game.minPlayers,
      ),
      game.maxPlayers,
    )
    const names = [...initial]

    const fields = h('div', { class: 'player-fields' })
    const countLabel = h('output', { class: 'stepper-value' })
    const minus = h(
      'button',
      { type: 'button', class: 'btn btn-round', 'aria-label': 'Remove player' },
      GLYPH.minus,
    )
    const plus = h(
      'button',
      { type: 'button', class: 'btn btn-round', 'aria-label': 'Add player' },
      '+',
    )

    const form = h(
      'form',
      {
        class: 'setup',
        onsubmit: (e: Event) => {
          e.preventDefault()
          const players = Array.from(
            { length: count },
            (_, i) => (names[i] ?? '').trim() || `Player ${i + 1}`,
          )
          const prev = state.sessions[game.id]
          state.sessions[game.id] = {
            players,
            scores: players.map((_, i) => dict(prev?.scores[i])),
            tiebreaks: players.map((_, i) => prev?.tiebreaks[i] ?? ''),
          }
          state.lastPlayers = players
          persist()
          location.hash = `#/play/${encodeURIComponent(game.id)}`
        },
      },
      h('h2', {}, 'Who is playing?'),
      h('div', { class: 'stepper' }, minus, countLabel, plus),
      fields,
      h(
        'button',
        { type: 'submit', class: 'btn btn-primary btn-block' },
        session ? 'Save' : 'Start',
      ),
    )

    function draw() {
      countLabel.textContent = `${count} players`
      minus.disabled = count <= game.minPlayers
      plus.disabled = count >= game.maxPlayers
      fields.replaceChildren(
        ...Array.from({ length: count }, (_, i) =>
          h(
            'label',
            { class: 'field' },
            h('span', {}, `Player ${i + 1}`),
            h('input', {
              type: 'text',
              value: names[i] ?? '',
              placeholder: `Player ${i + 1}`,
              autocomplete: 'off',
              enterkeyhint: i === count - 1 ? 'done' : 'next',
              maxlength: '24',
              oninput: (e: Event) => {
                names[i] = inputOf(e).value
              },
              onkeydown: (e: Event) => {
                if ((e as KeyboardEvent).key !== 'Enter') return
                e.preventDefault()
                const next = fields.querySelectorAll('input')[i + 1]
                if (next) next.focus()
                else form.requestSubmit()
              },
            }),
          ),
        ),
      )
    }

    minus.addEventListener('click', () => {
      count--
      draw()
    })
    plus.addEventListener('click', () => {
      count++
      draw()
    })

    draw()
    show(form, game.name)
  }

  // --- Score sheet ---------------------------------------------------------

  /** One round's scores, as the current session or an earlier round holds them. */
  interface Scores {
    players: string[]
    scores: Values[]
    tiebreaks: string[]
  }

  /** Brings the scores in line with the players, after a game's configuration changed. */
  function repair(sheet: Scores) {
    sheet.scores = sheet.players.map((_, i) => dict(sheet.scores[i]))
    sheet.tiebreaks = sheet.players.map((_, i) => sheet.tiebreaks[i] ?? '')
  }

  function started(game: Game, sheet: Scores): boolean {
    return (
      sheet.scores.some((v) => hasAnyValue(game, v)) ||
      sheet.tiebreaks.some((v) => parseValue(v) !== null)
    )
  }

  /**
   * The score table. Editable, it shows inputs and calls `onChange` after every
   * keystroke; otherwise it shows the values as text.
   */
  function scoreTable(
    game: Game,
    sheet: Scores,
    editable: boolean,
    onChange: () => void = () => {},
  ): { wrap: HTMLElement; inputs: HTMLInputElement[] } {
    const n = sheet.players.length
    const inputs: HTMLInputElement[] = []

    function cell(
      value: string | undefined,
      opts: { negative: boolean; decimal: boolean; title: string; hint: string; label: string },
      onValue: (v: string) => void,
    ): HTMLElement {
      if (!editable) {
        return h('span', { class: 'score-value', 'aria-label': opts.label }, value ?? '')
      }
      const input = h('input', {
        type: 'text',
        class: 'score-input',
        value: value ?? '',
        autocomplete: 'off',
        enterkeyhint: 'next',
        'aria-label': opts.label,
        oninput: (e: Event) => {
          const target = inputOf(e)
          const v = target.value.trim()
          target.classList.toggle('invalid', v !== '' && v !== '-' && parseValue(v) === null)
          onValue(target.value)
          update()
          onChange()
        },
        onkeydown: (e: Event) => {
          if ((e as KeyboardEvent).key !== 'Enter') return
          e.preventDefault()
          const target = inputOf(e)
          const next = inputs[inputs.indexOf(target) + 1]
          if (next) next.focus()
          else target.blur()
        },
      })
      keypad.attach(input, {
        negative: opts.negative,
        decimal: opts.decimal,
        title: opts.title,
        hint: opts.hint,
      })
      inputs.push(input)
      return input
    }

    const cols = sheet.players.map(() => h('col', {}))
    const rankMarks = sheet.players.map(() => h('span', { class: 'player-rank' }))
    const playerCells = sheet.players.map((p, i) =>
      h(
        'th',
        { scope: 'col', class: 'player', title: p },
        rankMarks[i],
        h('span', { class: 'player-name' }, p),
      ),
    )
    const head = h('tr', {}, h('th', { class: 'corner', scope: 'col' }, 'Player'), playerCells)

    const rows = game.categories.map((cat) =>
      h(
        'tr',
        {},
        h(
          'th',
          { scope: 'row', class: 'cat' },
          h('span', { class: 'cat-label' }, cat.label),
          multLabel(cat.multiplier)
            ? h('span', { class: 'mult' }, multLabel(cat.multiplier))
            : null,
        ),
        sheet.players.map((p, i) =>
          h(
            'td',
            {},
            cell(
              sheet.scores[i]?.[cat.id],
              {
                negative: cat.allowNegative,
                decimal: cat.allowDecimal,
                title: `${cat.label} ${GLYPH.middot} ${p}`,
                hint: cat.hint,
                label: `${cat.label}, ${p}`,
              },
              (v) => {
                const values = sheet.scores[i]
                if (!values) return
                if (v === '') delete values[cat.id]
                else values[cat.id] = v
              },
            ),
          ),
        ),
      ),
    )

    const totalCells = sheet.players.map(() => h('td', { class: 'total' }))
    const foot = [h('tr', { class: 'total-row' }, h('th', { scope: 'row' }, 'Total'), totalCells)]

    const tb = game.tiebreaker
    if (tb) {
      foot.push(
        h(
          'tr',
          { class: 'tiebreak-row' },
          h('th', { scope: 'row', class: 'cat' }, h('span', { class: 'cat-label' }, tb.label)),
          sheet.players.map((p, i) =>
            h(
              'td',
              {},
              cell(
                sheet.tiebreaks[i],
                {
                  negative: true,
                  decimal: false,
                  title: `${tb.label} ${GLYPH.middot} ${p}`,
                  hint: `Tiebreaker: ${tb.hint || `${tb.winner === 'lowest' ? 'lower' : 'higher'} wins`}`,
                  label: `${tb.label}, ${p}`,
                },
                (v) => {
                  sheet.tiebreaks[i] = v
                },
              ),
            ),
          ),
        ),
      )
    }

    function update() {
      const scored = started(game, sheet)
      for (const row of standings(game, sheet.scores, sheet.tiebreaks)) {
        const total = totalCells[row.index]
        const mark = rankMarks[row.index]
        if (!total || !mark) continue
        const leader = scored && row.rank === 1
        total.textContent = fmt(row.total)
        total.classList.toggle('leader', leader)
        mark.textContent = !scored ? '' : leader ? GLYPH.trophy : `${row.rank}.`
        playerCells[row.index]?.classList.toggle('leader', leader)
        cols[row.index]?.classList.toggle('leader', leader)
      }
    }
    update()

    const table = h(
      'table',
      { class: `score-table players-${n}` },
      h('colgroup', {}, h('col', { class: 'col-label' }), cols),
      h('thead', {}, head),
      h('tbody', {}, rows),
      h('tfoot', {}, foot),
    )
    const wrap = h(
      'div',
      { class: n > 6 ? 'table-wrap scroll-x' : 'table-wrap', style: `--cols: ${n}` },
      table,
    )
    return { wrap, inputs }
  }

  /** The winners ("Bo 19") and the others ("Ann 16, Cleo 0"), best first. */
  function roundSummary(game: Game, round: Round): HTMLElement[] {
    const rows = standings(game, round.scores, round.tiebreaks).sort(
      (a, b) => a.rank - b.rank || a.index - b.index,
    )
    const label = (r: (typeof rows)[number]) => `${round.players[r.index]} ${fmt(r.total)}`
    return [
      h(
        'span',
        { class: 'round-winner' },
        `${GLYPH.trophy} ${rows
          .filter((r) => r.rank === 1)
          .map(label)
          .join(', ')}`,
      ),
      h(
        'span',
        { class: 'round-others' },
        rows
          .filter((r) => r.rank !== 1)
          .map(label)
          .join(', '),
      ),
    ]
  }

  function renderSheet(game: Game) {
    const stored = state.sessions[game.id]
    const n = stored?.players.length ?? 0
    // The game's player limits may have been edited since the session started.
    if (!stored || n < game.minPlayers || n > game.maxPlayers) {
      location.replace(`#/setup/${encodeURIComponent(game.id)}`)
      return
    }
    const session: Session = stored
    repair(session)

    const newRound = h(
      'button',
      {
        type: 'button',
        class: 'btn btn-primary',
        disabled: !started(game, session),
        onclick: () => {
          const round: Round = {
            id: Date.now().toString(36),
            finished: new Date().toISOString(),
            players: session.players,
            scores: session.scores,
            tiebreaks: session.tiebreaks,
          }
          session.history = [round, ...(session.history ?? [])]
          session.scores = session.players.map(() => dict())
          session.tiebreaks = session.players.map(() => '')
          persist()
          renderSheet(game)
        },
      },
      'New round',
    )

    const { wrap, inputs } = scoreTable(game, session, true, () => {
      newRound.disabled = !started(game, session)
      persist()
    })

    const history = session.history ?? []
    const view = h(
      'section',
      { class: 'sheet' },
      game.description ? h('p', { class: 'sheet-description' }, game.description) : null,
      wrap,
      h(
        'div',
        { class: 'sheet-actions' },
        newRound,
        h('a', { class: 'btn', href: `#/setup/${encodeURIComponent(game.id)}` }, 'Change players'),
      ),
      history.length ? h('h2', {}, 'Earlier rounds') : null,
      history.length
        ? h(
            'ul',
            { class: 'rounds' },
            history.map((round) =>
              h(
                'li',
                {},
                h(
                  'a',
                  {
                    class: 'round-card',
                    href: `#/round/${encodeURIComponent(game.id)}/${encodeURIComponent(round.id)}`,
                  },
                  h('span', { class: 'round-date' }, roundDate(round.finished)),
                  roundSummary(game, round),
                ),
              ),
            ),
          )
        : null,
    )

    show(view, game.name)
    keypad.setInputs(inputs)
  }

  function renderRound(game: Game, roundId: string, editing = false) {
    const history = state.sessions[game.id]?.history ?? []
    const round = history.find((r) => r.id === roundId)
    if (!round) return notFound()
    repair(round)

    const { wrap, inputs } = scoreTable(game, round, editing, persist)
    const sheetHref = `#/play/${encodeURIComponent(game.id)}`

    const actions = editing
      ? [
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              onclick: () => renderRound(game, roundId),
            },
            'Done',
          ),
        ]
      : [
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => renderRound(game, roundId, true),
            },
            'Edit',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-danger',
              onclick: () => {
                const session = state.sessions[game.id]
                if (!session?.history) return
                const index = session.history.indexOf(round)
                session.history.splice(index, 1)
                persist()
                location.hash = sheetHref
                toast('Round deleted', 'Undo', () => {
                  const current = state.sessions[game.id]
                  if (!current) return
                  current.history ??= []
                  current.history.splice(index, 0, round)
                  persist()
                  route()
                })
              },
            },
            'Delete round',
          ),
        ]

    const view = h(
      'section',
      { class: 'sheet' },
      h('h2', { class: 'round-title' }, `Round of ${roundDate(round.finished)}`),
      wrap,
      h('div', { class: 'sheet-actions' }, actions),
    )

    show(view, game.name)
    keypad.setInputs(inputs)
  }

  /** A message at the bottom of the screen with one action, gone after a few seconds. */
  function toast(message: string, action: string, onAction: () => void) {
    doc.querySelector('.toast')?.remove()
    const el = h(
      'div',
      { class: 'toast', role: 'status' },
      h('span', {}, message),
      h(
        'button',
        {
          type: 'button',
          class: 'btn toast-action',
          onclick: () => {
            el.remove()
            onAction()
          },
        },
        action,
      ),
    )
    doc.body.append(el)
    setTimeout(() => el.remove(), 8000)
  }

  // --- Router --------------------------------------------------------------

  function notFound() {
    show(
      h(
        'section',
        { class: 'home' },
        h('h1', {}, 'Game not found'),
        h('a', { class: 'btn btn-primary', href: '#/' }, 'Back to overview'),
      ),
      'Playculator',
      { back: false },
    )
  }

  function route() {
    const [, view, rawId, rawRound] = location.hash.replace(/^#/, '').split('/')
    const id = rawId ? decodeURIComponent(rawId) : null
    const game = id ? findGame(id) : null

    switch (view) {
      case 'play':
        return game ? renderSheet(game) : notFound()
      case 'round':
        return game && rawRound ? renderRound(game, decodeURIComponent(rawRound)) : notFound()
      case 'setup':
        return game ? renderSetup(game) : notFound()
      default:
        return renderHome()
    }
  }
}
