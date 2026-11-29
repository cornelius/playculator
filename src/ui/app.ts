import {
  type CategoryConfig,
  categoryLines,
  hasAnyValue,
  normalizeGame,
  parseCategoryLines,
  parseValue,
  standings,
  type Values,
} from '../core/scoring'
import { h, inputOf } from './dom'
import { builtinGames, type PlayableGame } from './games'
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

const TEMPLATE = {
  name: '',
  minPlayers: 2,
  maxPlayers: 6,
  winner: 'highest',
  categories: [{ label: 'Round 1' }, { label: 'Round 2' }, { label: 'Round 3' }],
}

/** A game configuration as the editor works on it. */
type Config = Record<string, unknown> & {
  name?: string
  description?: string
  minPlayers?: number
  maxPlayers?: number
  winner?: string
  categories?: CategoryConfig[]
  tiebreaker?: { label?: string; winner?: string; hint?: string }
}

/**
 * Starts the app in a page laid out like index.html: a `.topbar` holding
 * `.topbar-left` and `#topbar-actions`, and a `#app` element for the views.
 * Returns a function that stops it.
 */
export function start(doc: Document = document): () => void {
  const query = <T extends Element>(selector: string): T => {
    const found = doc.querySelector<T>(selector)
    if (!found) throw new Error(`no ${selector} element`)
    return found
  }
  const app = query<HTMLElement>('#app')
  const topbar = query<HTMLElement>('.topbar')
  const topbarActions = query<HTMLElement>('#topbar-actions')

  const key = storageKey(location.pathname)
  const state: State = load(key)
  const persist = () => save(key, state)
  const builtin = builtinGames()
  const keypad: Keypad = createKeypad(doc.body)

  const preview = previewNumber(location.pathname)
  if (preview) query('.topbar-left').append(previewBadge(preview))

  const resize = new ResizeObserver(() =>
    doc.documentElement.style.setProperty('--sticky-top', `${topbar.offsetHeight}px`),
  )
  resize.observe(topbar)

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

  function customGames(): PlayableGame[] {
    return state.customGames.flatMap((cfg) => {
      const { game } = normalizeGame(cfg)
      return game ? [{ ...game, builtin: false }] : []
    })
  }

  function allGames(): PlayableGame[] {
    return [...builtin, ...customGames()]
  }

  function findGame(id: string): PlayableGame | null {
    return allGames().find((g) => g.id === id) ?? null
  }

  function storedIndex(id: string): number {
    return state.customGames.findIndex((c) => normalizeGame(c).game?.id === id)
  }

  function rawConfig(game: PlayableGame): Config {
    if (!game.builtin) return (state.customGames[storedIndex(game.id)] ?? {}) as Config
    const { builtin: _, ...cfg } = game
    return cfg as unknown as Config
  }

  // --- Chrome --------------------------------------------------------------

  function previewBadge(pr: string): HTMLElement {
    const repoUrl = (import.meta.env.VITE_REPO_URL ?? '').replace(/\/+$/, '')
    const label = [h('span', { class: 'preview-word' }, 'Preview '), `#${pr}`]
    const note = 'Preview data is stored separately from the live site'
    if (!/^https:\/\//.test(repoUrl)) {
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

  function show(view: HTMLElement, actions: HTMLElement[] = []) {
    keypad.hide()
    app.replaceChildren(view)
    topbarActions.replaceChildren(...actions)
    window.scrollTo(0, 0)
  }

  function backButton() {
    return h(
      'button',
      {
        type: 'button',
        class: 'btn btn-ghost btn-small',
        onclick: () => {
          if (history.length > 1) history.back()
          else location.hash = '#/'
        },
      },
      `${GLYPH.back} Back`,
    )
  }

  // --- Home ----------------------------------------------------------------

  function renderHome() {
    const list = h(
      'ul',
      { class: 'game-list' },
      allGames().map((g) => {
        const session = state.sessions[g.id]
        const running = session?.scores.some((v) => hasAnyValue(g, v))
        return h(
          'li',
          {},
          h(
            'a',
            { class: 'game-card', href: `#/play/${encodeURIComponent(g.id)}` },
            h('span', { class: 'game-name' }, g.name),
            h(
              'span',
              { class: 'game-meta' },
              playersLabel(g.minPlayers, g.maxPlayers),
              running ? h('span', { class: 'badge' }, 'in progress') : null,
              g.builtin ? null : h('span', { class: 'badge badge-muted' }, 'custom'),
            ),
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
        h('a', { class: 'btn btn-secondary btn-block', href: '#/edit' }, '+ Create custom game'),
        h(
          'p',
          { class: 'disclaimer' },
          'Unofficial fan-made scoring tool, not affiliated with or endorsed by any game publisher. ' +
            'Game names are trademarks of their respective owners and are used only to identify ' +
            'the game a score sheet is meant for.',
        ),
      ),
    )
  }

  // --- Player setup --------------------------------------------------------

  function renderSetup(game: PlayableGame) {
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
      h('h1', {}, game.name),
      h('p', { class: 'muted' }, 'Who is playing?'),
      h('div', { class: 'stepper' }, minus, countLabel, plus),
      fields,
      h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Start'),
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
    show(form, [backButton()])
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

  function started(game: PlayableGame, sheet: Scores): boolean {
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
    game: PlayableGame,
    sheet: Scores,
    editable: boolean,
    onChange: () => void = () => {},
  ): { wrap: HTMLElement; inputs: HTMLInputElement[] } {
    const n = sheet.players.length
    const inputs: HTMLInputElement[] = []

    function cell(
      value: string | undefined,
      opts: { negative: boolean; title: string; hint: string; label: string },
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
      keypad.attach(input, { negative: opts.negative, title: opts.title, hint: opts.hint })
      inputs.push(input)
      return input
    }

    const rankMarks = sheet.players.map(() => h('span', { class: 'player-rank' }))
    const playerCells = sheet.players.map((p, i) =>
      h(
        'th',
        { scope: 'col', class: 'player', title: p },
        rankMarks[i],
        h('span', { class: 'player-name' }, p),
      ),
    )
    const head = h('tr', {}, h('th', { class: 'corner', scope: 'col' }, ''), playerCells)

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
      }
    }
    update()

    const table = h(
      'table',
      { class: `score-table players-${n}` },
      h(
        'colgroup',
        {},
        h('col', { class: 'col-label' }),
        sheet.players.map(() => h('col', {})),
      ),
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

  /** "Bo 19, Ann 16, Cleo 0", best first, with the winner marked. */
  function roundSummary(game: PlayableGame, round: Round): string {
    return standings(game, round.scores, round.tiebreaks)
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(
        (r) => `${r.rank === 1 ? `${GLYPH.trophy} ` : ''}${round.players[r.index]} ${fmt(r.total)}`,
      )
      .join(', ')
  }

  function renderSheet(game: PlayableGame) {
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
        class: 'btn btn-secondary',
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
      h('h1', {}, game.name),
      game.description ? h('p', { class: 'sheet-description' }, game.description) : null,
      wrap,
      h(
        'div',
        { class: 'sheet-actions' },
        newRound,
        h(
          'a',
          { class: 'btn btn-secondary', href: `#/setup/${encodeURIComponent(game.id)}` },
          'Change players',
        ),
        h(
          'a',
          { class: 'btn btn-ghost', href: `#/edit/${encodeURIComponent(game.id)}` },
          game.builtin ? 'Use as template' : 'Edit game',
        ),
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
                  h('span', { class: 'round-summary' }, roundSummary(game, round)),
                ),
              ),
            ),
          )
        : null,
    )

    show(view, [backButton()])
    keypad.setInputs(inputs)
  }

  function renderRound(game: PlayableGame, roundId: string, editing = false) {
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
              class: 'btn btn-secondary',
              onclick: () => renderRound(game, roundId, true),
            },
            'Edit',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-ghost',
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
      h('h1', {}, game.name),
      h('p', { class: 'sheet-description' }, `Round of ${roundDate(round.finished)}`),
      wrap,
      h('div', { class: 'sheet-actions' }, actions),
    )

    show(view, [backButton()])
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
          class: 'toast-action',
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

  // --- Game editor ---------------------------------------------------------

  function renderEditor(game: PlayableGame | null) {
    // Editing a builtin game creates a custom copy.
    const editing = game && !game.builtin ? game : null
    const base: Config = structuredClone(game ? rawConfig(game) : TEMPLATE)
    if (game?.builtin) {
      base.name = `${base.name} (copy)`
      delete base.id
    }

    const errorBox = h('div', { class: 'errors', role: 'alert' })
    const field = (label: string, input: HTMLElement, help?: string) =>
      h(
        'label',
        { class: 'field' },
        h('span', {}, label),
        input,
        help ? h('small', {}, help) : null,
      )
    const select = (options: [string, string][], value: string | undefined) => {
      const s = h(
        'select',
        {},
        options.map(([v, label]) => h('option', { value: v }, label)),
      )
      s.value = value === 'lowest' ? 'lowest' : 'highest'
      return s
    }
    const players = (value: number) =>
      h('input', {
        type: 'number',
        inputmode: 'numeric',
        min: '1',
        max: '20',
        value: String(value),
      })

    const nameIn = h('input', {
      type: 'text',
      value: base.name ?? '',
      required: true,
      maxlength: '40',
    })
    const descIn = h('input', { type: 'text', value: base.description ?? '' })
    const minIn = players(base.minPlayers ?? 1)
    const maxIn = players(base.maxPlayers ?? 8)
    const winnerIn = select(
      [
        ['highest', 'Highest score wins'],
        ['lowest', 'Lowest score wins'],
      ],
      base.winner,
    )
    const catIn = h('textarea', { rows: '8', spellcheck: 'false' })
    catIn.value = categoryLines(base.categories ?? [])
    const tbLabelIn = h('input', {
      type: 'text',
      value: base.tiebreaker?.label ?? '',
      placeholder: 'optional',
    })
    const tbWinnerIn = select(
      [
        ['highest', 'Higher value wins'],
        ['lowest', 'Lower value wins'],
      ],
      base.tiebreaker?.winner,
    )
    const jsonIn = h('textarea', { rows: '12', spellcheck: 'false', class: 'mono' })

    function formToConfig(): Config {
      // An existing category with the same label keeps its id and extra fields;
      // each is matched at most once, so repeated labels keep their own ids.
      const unused = [...(base.categories ?? [])]
      const categories = parseCategoryLines(catIn.value).map((c) => {
        const idx = unused.findIndex((o) => o.label === c.label)
        if (idx === -1) return c
        const [prev] = unused.splice(idx, 1)
        return { ...prev, label: c.label, multiplier: c.multiplier, hint: c.hint }
      })
      const cfg: Config = {
        ...base,
        name: nameIn.value.trim(),
        description: descIn.value.trim() || undefined,
        minPlayers: Number.parseInt(minIn.value, 10),
        maxPlayers: Number.parseInt(maxIn.value, 10),
        winner: winnerIn.value,
        categories,
      }
      if (tbLabelIn.value.trim()) {
        cfg.tiebreaker = {
          ...base.tiebreaker,
          label: tbLabelIn.value.trim(),
          winner: tbWinnerIn.value,
        }
      } else delete cfg.tiebreaker
      return JSON.parse(JSON.stringify(cfg))
    }

    function showErrors(...content: (Node | string)[]) {
      errorBox.replaceChildren(...content)
      errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }

    function store(cfg: unknown) {
      const { game: norm, errors } = normalizeGame(cfg)
      if (!norm) {
        showErrors(
          h(
            'ul',
            {},
            errors.map((e) => h('li', {}, e)),
          ),
        )
        return
      }
      let id = editing ? editing.id : norm.id
      if (!editing) {
        const taken = new Set(allGames().map((g) => g.id))
        const b = id
        for (let i = 2; taken.has(id); i++) id = `${b}-${i}`
      }
      const stored = { ...(cfg as Config), id }
      if (editing) state.customGames[storedIndex(editing.id)] = stored
      else state.customGames.push(stored)
      persist()
      location.hash = `#/play/${encodeURIComponent(id)}`
    }

    const form = h(
      'form',
      {
        class: 'editor',
        onsubmit: (e: Event) => {
          e.preventDefault()
          store(formToConfig())
        },
      },
      h('h1', {}, editing ? 'Edit game' : 'New game'),
      errorBox,
      field('Name', nameIn),
      field('Description', descIn, 'Shown above the score sheet.'),
      h('div', { class: 'field-row' }, field('Min. players', minIn), field('Max. players', maxIn)),
      field('Winner', winnerIn),
      field(
        'Categories',
        catIn,
        'One per line. Optionally with factor and hint: "Gold; 3; per coin". A negative factor subtracts points: "Penalties; -1".',
      ),
      h(
        'div',
        { class: 'field-row' },
        field('Tiebreaker', tbLabelIn),
        field('Tiebreaker winner', tbWinnerIn),
      ),
      h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Save'),
      h(
        'details',
        {
          class: 'json',
          ontoggle: (e: Event) => {
            if ((e.target as HTMLDetailsElement).open) {
              jsonIn.value = JSON.stringify(formToConfig(), null, 2)
            }
          },
        },
        h('summary', {}, 'Show / import JSON'),
        h('p', { class: 'muted' }, 'Copy to share, or paste a configuration.'),
        jsonIn,
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-secondary btn-block',
            onclick: () => {
              try {
                store(JSON.parse(jsonIn.value))
              } catch (err) {
                showErrors(`Invalid JSON: ${(err as Error).message}`)
              }
            },
          },
          'Save JSON',
        ),
      ),
      editing
        ? h(
            'button',
            {
              type: 'button',
              class: 'btn btn-danger btn-block',
              onclick: () => {
                if (!confirm(`Really delete "${editing.name}"?`)) return
                state.customGames = state.customGames.filter(
                  (c) => normalizeGame(c).game?.id !== editing.id,
                )
                delete state.sessions[editing.id]
                persist()
                location.hash = '#/'
              },
            },
            'Delete game',
          )
        : null,
    )

    show(form, [backButton()])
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
      case 'edit':
        return id && !game ? notFound() : renderEditor(game)
      default:
        return renderHome()
    }
  }
}
