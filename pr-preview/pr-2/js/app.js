import {
  normalizeGame,
  standings,
  hasAnyValue,
  parseValue,
  parseCategoryLines,
  categoryLines,
} from './scoring.js';
import { createKeypad } from './keypad.js';

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

// PR previews (/pr-preview/pr-<n>/) share the origin – and so localStorage – with the live
// site. Give each preview its own key so it can never read or overwrite the live data.
const previewMatch = location.pathname.match(/\/pr-preview\/pr-(\d+)\//);
const PREVIEW_PR = previewMatch ? previewMatch[1] : null;
const STORAGE_KEY = PREVIEW_PR ? `playculator:v1:preview:pr-${PREVIEW_PR}` : 'playculator:v1';

// Dictionaries keyed by user-controlled ids (game ids, category ids) use a null
// prototype, so ids like "constructor" or "__proto__" behave like any other key.
const dict = (obj) => Object.assign(Object.create(null), obj);

function loadState() {
  const state = { lastPlayers: [], sessions: dict(), customGames: [] };
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s && typeof s === 'object') {
      if (Array.isArray(s.lastPlayers)) state.lastPlayers = s.lastPlayers;
      if (Array.isArray(s.customGames)) state.customGames = s.customGames;
      if (s.sessions && typeof s.sessions === 'object') state.sessions = dict(s.sessions);
    }
  } catch {
    /* ignore */
  }
  return state;
}

const state = loadState();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage may be unavailable (private mode) – app still works */
  }
}

// ---------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------

let builtinGames = [];

async function loadBuiltinGames() {
  const files = await fetch('games/index.json').then((r) => r.json());
  const configs = await Promise.all(
    files.map((f) =>
      fetch(`games/${f}`)
        .then((r) => r.json())
        .catch(() => null),
    ),
  );
  builtinGames = configs
    .map((cfg) => normalizeGame(cfg))
    .filter((r) => {
      if (r.errors.length) console.warn('Invalid game configuration', r.errors);
      return r.game;
    })
    .map((r) => ({ ...r.game, builtin: true }));
}

function customGames() {
  return state.customGames
    .map((cfg) => normalizeGame(cfg).game)
    .filter(Boolean)
    .map((g) => ({ ...g, builtin: false }));
}

function allGames() {
  return [...builtinGames, ...customGames()];
}

function findGame(id) {
  return allGames().find((g) => g.id === id) || null;
}

function rawConfig(game) {
  if (!game.builtin) return state.customGames.find((c) => normalizeGame(c).game?.id === game.id);
  const { builtin, ...cfg } = game;
  return cfg;
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const app = document.getElementById('app');
const topbarActions = document.getElementById('topbar-actions');
const topbar = document.querySelector('.topbar');
if (PREVIEW_PR) {
  // The badge sits next to (not inside) the home link and links to the pull request
  // when the deploy recorded the repository URL.
  const repoUrl = document.querySelector('meta[name="playculator:repo-url"]')?.content.replace(/\/+$/, '');
  // "Preview" is hidden on very narrow screens; the accessible name stays complete.
  const label = [h('span', { class: 'preview-word' }, 'Preview '), `#${PREVIEW_PR}`];
  const note = 'Preview data is stored separately from the live site';
  topbar.querySelector('.topbar-left').append(
    /^https:\/\//.test(repoUrl || '')
      ? h(
          'a',
          {
            class: 'preview-badge',
            href: `${repoUrl}/pull/${PREVIEW_PR}`,
            target: '_blank',
            rel: 'noopener',
            title: `Open pull request #${PREVIEW_PR}. ${note}.`,
            'aria-label': `Preview of pull request #${PREVIEW_PR} – open pull request`,
          },
          label,
          ' ↗',
        )
      : h('span', { class: 'preview-badge', title: note, 'aria-label': `Preview of pull request #${PREVIEW_PR}` }, label),
  );
}
const keypad = createKeypad();

// Sticky table headers sit right below the (sticky) top bar.
new ResizeObserver(() =>
  document.documentElement.style.setProperty('--sticky-top', `${topbar.offsetHeight}px`),
).observe(topbar);

function mount(view, actions = []) {
  keypad.hide();
  app.replaceChildren(view);
  topbarActions.replaceChildren(...actions);
  window.scrollTo(0, 0);
}

const fmt = (n) =>
  Number.isInteger(n) ? String(n) : n.toLocaleString('en-US', { maximumFractionDigits: 2 });

const multLabel = (m) => (m === 1 ? '' : m === -1 ? '−' : `×${fmt(m)}`);

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

function renderHome() {
  const games = allGames();
  const list = h(
    'ul',
    { class: 'game-list' },
    games.map((g) => {
      const session = state.sessions[g.id];
      const running = session && session.scores.some((v) => hasAnyValue(g, v));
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
            `${g.minPlayers === g.maxPlayers ? g.minPlayers : `${g.minPlayers}–${g.maxPlayers}`} players`,
            running ? h('span', { class: 'badge' }, 'in progress') : null,
            g.builtin ? null : h('span', { class: 'badge badge-muted' }, 'custom'),
          ),
        ),
      );
    }),
  );

  mount(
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
  );
}

// ---------------------------------------------------------------------------
// Player setup
// ---------------------------------------------------------------------------

function renderSetup(game) {
  const session = state.sessions[game.id];
  const initial = session ? session.players : state.lastPlayers;
  let count = Math.min(
    Math.max(session ? session.players.length : initial.length || game.defaultPlayers, game.minPlayers),
    game.maxPlayers,
  );
  const names = [...initial];

  const fields = h('div', { class: 'player-fields' });
  const countLabel = h('output', { class: 'stepper-value' });
  const minus = h('button', { type: 'button', class: 'btn btn-round', 'aria-label': 'Remove player' }, '−');
  const plus = h('button', { type: 'button', class: 'btn btn-round', 'aria-label': 'Add player' }, '+');

  function draw() {
    countLabel.textContent = `${count} players`;
    minus.disabled = count <= game.minPlayers;
    plus.disabled = count >= game.maxPlayers;
    fields.replaceChildren(
      ...Array.from({ length: count }, (_, i) =>
        h(
          'label',
          { class: 'field' },
          h('span', {}, `Player ${i + 1}`),
          h('input', {
            type: 'text',
            value: names[i] || '',
            placeholder: `Player ${i + 1}`,
            autocomplete: 'off',
            enterkeyhint: i === count - 1 ? 'done' : 'next',
            maxlength: '24',
            oninput: (e) => (names[i] = e.target.value),
            onkeydown: (e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const next = fields.querySelectorAll('input')[i + 1];
              next ? next.focus() : form.requestSubmit();
            },
          }),
        ),
      ),
    );
  }

  minus.addEventListener('click', () => {
    count--;
    draw();
  });
  plus.addEventListener('click', () => {
    count++;
    draw();
  });

  const form = h(
    'form',
    {
      class: 'setup',
      onsubmit: (e) => {
        e.preventDefault();
        const players = Array.from({ length: count }, (_, i) => (names[i] || '').trim() || `Player ${i + 1}`);
        const prev = state.sessions[game.id];
        state.sessions[game.id] = {
          players,
          scores: players.map((_, i) => dict(prev?.scores[i])),
          tiebreaks: players.map((_, i) => prev?.tiebreaks?.[i] ?? ''),
        };
        state.lastPlayers = players;
        save();
        location.hash = `#/play/${encodeURIComponent(game.id)}`;
      },
    },
    h('h1', {}, game.name),
    h('p', { class: 'muted' }, 'Who is playing?'),
    h('div', { class: 'stepper' }, minus, countLabel, plus),
    fields,
    h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Start'),
  );

  draw();
  mount(form, [backButton()]);
}

// ---------------------------------------------------------------------------
// Score sheet
// ---------------------------------------------------------------------------

function renderSheet(game) {
  const session = state.sessions[game.id];
  // Missing session, or player count outside the (possibly edited) limits → setup.
  const n = session?.players.length;
  if (!session || n < game.minPlayers || n > game.maxPlayers) {
    location.replace(`#/setup/${encodeURIComponent(game.id)}`);
    return;
  }

  // Repair sessions after a game config changed.
  session.scores = session.players.map((_, i) => dict(session.scores?.[i]));
  session.tiebreaks = session.players.map((_, i) => session.tiebreaks?.[i] ?? '');

  const description = game.description ? h('p', { class: 'sheet-description' }, game.description) : null;
  const inputs = [];

  function numberInput(value, { negative, onValue, title, hint, label }) {
    const input = h('input', {
      type: 'text',
      class: 'score-input',
      value: value ?? '',
      autocomplete: 'off',
      enterkeyhint: 'next',
      'aria-label': label,
      oninput: (e) => {
        const v = e.target.value;
        e.target.classList.toggle('invalid', v.trim() !== '' && v.trim() !== '-' && parseValue(v) === null);
        onValue(v);
        update();
      },
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const idx = inputs.indexOf(e.target);
        const next = inputs[idx + 1];
        next ? next.focus() : e.target.blur();
      },
    });
    keypad.attach(input, { negative, title, hint });
    inputs.push(input);
    return input;
  }

  const head = h(
    'tr',
    {},
    h('th', { class: 'corner', scope: 'col' }, ''),
    session.players.map((p) => h('th', { scope: 'col', class: 'player', title: p }, h('span', {}, p))),
  );

  const rows = game.categories.map((cat) =>
    h(
      'tr',
      {},
      h(
        'th',
        { scope: 'row', class: 'cat' },
        h('span', { class: 'cat-label' }, cat.label),
        multLabel(cat.multiplier) ? h('span', { class: 'mult' }, multLabel(cat.multiplier)) : null,
      ),
      session.players.map((p, i) =>
        h(
          'td',
          {},
          numberInput(session.scores[i][cat.id], {
            negative: cat.allowNegative,
            title: `${cat.label} · ${p}`,
            hint: cat.hint,
            label: `${cat.label} – ${p}`,
            onValue: (v) => {
              if (v === '') delete session.scores[i][cat.id];
              else session.scores[i][cat.id] = v;
            },
          }),
        ),
      ),
    ),
  );

  const totalCells = session.players.map(() => h('td', { class: 'total' }));
  const rankCells = session.players.map(() => h('td', { class: 'rank' }));

  const foot = [h('tr', { class: 'total-row' }, h('th', { scope: 'row' }, 'Total'), totalCells)];

  if (game.tiebreaker) {
    const tb = game.tiebreaker;
    foot.push(
      h(
        'tr',
        { class: 'tiebreak-row' },
        h('th', { scope: 'row', class: 'cat' }, h('span', { class: 'cat-label' }, tb.label)),
        session.players.map((p, i) =>
          h(
            'td',
            {},
            numberInput(session.tiebreaks[i], {
              negative: true,
              title: `${tb.label} · ${p}`,
              hint: `Tiebreaker: ${tb.hint || `${tb.winner === 'lowest' ? 'lower' : 'higher'} wins`}`,
              label: `${tb.label} – ${p}`,
              onValue: (v) => (session.tiebreaks[i] = v),
            }),
          ),
        ),
      ),
    );
  }
  foot.push(h('tr', { class: 'rank-row' }, h('th', { scope: 'row' }, 'Rank'), rankCells));

  const table = h(
    'table',
    { class: `score-table players-${n}` },
    h('colgroup', {}, h('col', { class: 'col-label' }), session.players.map(() => h('col', {}))),
    h('thead', {}, head),
    h('tbody', {}, rows),
    h('tfoot', {}, foot),
  );

  const results = h('ol', { class: 'results' });

  function update() {
    const st = standings(game, session.scores, session.tiebreaks);
    const started = session.scores.some((v) => hasAnyValue(game, v));
    st.forEach((row) => {
      totalCells[row.index].textContent = fmt(row.total);
      rankCells[row.index].textContent = started ? (row.rank === 1 ? '🏆' : `${row.rank}.`) : '–';
      const leader = started && row.rank === 1;
      totalCells[row.index].classList.toggle('leader', leader);
      head.children[row.index + 1].classList.toggle('leader', leader);
    });

    results.replaceChildren(
      ...[...st]
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((row) =>
          h(
            'li',
            { class: started && row.rank === 1 ? 'leader' : '' },
            h('span', { class: 'r-rank' }, started ? `${row.rank}.` : '–'),
            h('span', { class: 'r-name' }, session.players[row.index]),
            game.tiebreaker && row.tiebreak !== null
              ? h('span', { class: 'r-tb', title: game.tiebreaker.label }, `(${fmt(row.tiebreak)})`)
              : null,
            h('span', { class: 'r-total' }, fmt(row.total)),
          ),
        ),
    );
    save();
  }

  const resetBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary',
      onclick: () => {
        if (!confirm('Clear all scores and start a new round?')) return;
        session.scores = session.players.map(() => dict());
        session.tiebreaks = session.players.map(() => '');
        save();
        renderSheet(game);
      },
    },
    'New round',
  );

  const view = h(
    'section',
    { class: 'sheet' },
    h('h1', {}, game.name),
    description,
    h('div', { class: n > 6 ? 'table-wrap scroll-x' : 'table-wrap', style: `--cols: ${n}` }, table),
    h('h2', {}, 'Standings'),
    results,
    h(
      'div',
      { class: 'sheet-actions' },
      resetBtn,
      h('a', { class: 'btn btn-secondary', href: `#/setup/${encodeURIComponent(game.id)}` }, 'Change players'),
      h(
        'a',
        { class: 'btn btn-ghost', href: `#/edit/${encodeURIComponent(game.id)}` },
        game.builtin ? 'Use as template' : 'Edit game',
      ),
    ),
  );

  update();
  mount(view, [backButton()]);
  keypad.setInputs(inputs);
}

// ---------------------------------------------------------------------------
// Game editor
// ---------------------------------------------------------------------------

const TEMPLATE = {
  name: '',
  minPlayers: 2,
  maxPlayers: 6,
  winner: 'highest',
  categories: [{ label: 'Round 1' }, { label: 'Round 2' }, { label: 'Round 3' }],
};

function renderEditor(game) {
  // Editing a builtin game creates a custom copy.
  const editingCustom = game && !game.builtin;
  const base = game ? structuredClone(rawConfig(game)) : structuredClone(TEMPLATE);
  if (game?.builtin) {
    base.name = `${base.name} (copy)`;
    delete base.id;
  }

  const errorBox = h('div', { class: 'errors', role: 'alert' });
  const field = (label, input, help) =>
    h('label', { class: 'field' }, h('span', {}, label), input, help ? h('small', {}, help) : null);

  const nameIn = h('input', { type: 'text', value: base.name || '', required: true, maxlength: '40' });
  const descIn = h('input', { type: 'text', value: base.description || '' });
  const minIn = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '20', value: String(base.minPlayers ?? 1) });
  const maxIn = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '20', value: String(base.maxPlayers ?? 8) });
  const winnerIn = h(
    'select',
    {},
    h('option', { value: 'highest' }, 'Highest score wins'),
    h('option', { value: 'lowest' }, 'Lowest score wins'),
  );
  winnerIn.value = base.winner === 'lowest' ? 'lowest' : 'highest';
  const catIn = h('textarea', { rows: '8', spellcheck: 'false' });
  catIn.value = categoryLines(base.categories || []);
  const tbLabelIn = h('input', { type: 'text', value: base.tiebreaker?.label || '', placeholder: 'optional' });
  const tbWinnerIn = h(
    'select',
    {},
    h('option', { value: 'highest' }, 'Higher value wins'),
    h('option', { value: 'lowest' }, 'Lower value wins'),
  );
  tbWinnerIn.value = base.tiebreaker?.winner === 'lowest' ? 'lowest' : 'highest';

  const jsonIn = h('textarea', { rows: '12', spellcheck: 'false', class: 'mono' });

  function formToConfig() {
    const cats = parseCategoryLines(catIn.value);
    // Keep ids / extra fields of existing categories with the same label.
    // Each existing category is matched at most once, so repeated labels keep their own ids.
    const unused = [...(base.categories || [])];
    const categories = cats.map((c) => {
      const idx = unused.findIndex((o) => o.label === c.label);
      if (idx === -1) return c;
      const [prev] = unused.splice(idx, 1);
      return { ...prev, multiplier: c.multiplier, hint: c.hint };
    });
    const cfg = {
      ...base,
      name: nameIn.value.trim(),
      description: descIn.value.trim() || undefined,
      minPlayers: parseInt(minIn.value, 10),
      maxPlayers: parseInt(maxIn.value, 10),
      winner: winnerIn.value,
      categories,
    };
    if (tbLabelIn.value.trim()) {
      cfg.tiebreaker = { ...base.tiebreaker, label: tbLabelIn.value.trim(), winner: tbWinnerIn.value };
    } else delete cfg.tiebreaker;
    return JSON.parse(JSON.stringify(cfg));
  }

  function store(cfg) {
    const { game: norm, errors } = normalizeGame(cfg);
    if (errors.length) {
      errorBox.replaceChildren(h('ul', {}, errors.map((e) => h('li', {}, e))));
      errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    let id = editingCustom ? game.id : norm.id;
    if (!editingCustom) {
      const taken = new Set(allGames().map((g) => g.id));
      const b = id;
      for (let i = 2; taken.has(id); i++) id = `${b}-${i}`;
    }
    const stored = { ...cfg, id };
    if (editingCustom) {
      const idx = state.customGames.findIndex((c) => normalizeGame(c).game?.id === game.id);
      state.customGames[idx] = stored;
    } else {
      state.customGames.push(stored);
    }
    save();
    location.hash = `#/play/${encodeURIComponent(id)}`;
  }

  const form = h(
    'form',
    {
      class: 'editor',
      onsubmit: (e) => {
        e.preventDefault();
        store(formToConfig());
      },
    },
    h('h1', {}, editingCustom ? 'Edit game' : 'New game'),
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
    h('div', { class: 'field-row' }, field('Tiebreaker', tbLabelIn), field('Tiebreaker winner', tbWinnerIn)),
    h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Save'),
    h(
      'details',
      {
        class: 'json',
        ontoggle: (e) => {
          if (e.target.open) jsonIn.value = JSON.stringify(formToConfig(), null, 2);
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
              store(JSON.parse(jsonIn.value));
            } catch (err) {
              errorBox.replaceChildren(`Invalid JSON: ${err.message}`);
              errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          },
        },
        'Save JSON',
      ),
    ),
    editingCustom
      ? h(
          'button',
          {
            type: 'button',
            class: 'btn btn-danger btn-block',
            onclick: () => {
              if (!confirm(`Really delete "${game.name}"?`)) return;
              state.customGames = state.customGames.filter((c) => normalizeGame(c).game?.id !== game.id);
              delete state.sessions[game.id];
              save();
              location.hash = '#/';
            },
          },
          'Delete game',
        )
      : null,
  );

  mount(form, [backButton()]);
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

function backButton() {
  return h(
    'button',
    {
      type: 'button',
      class: 'btn btn-ghost btn-small',
      onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/')),
    },
    '‹ Back',
  );
}

function notFound() {
  mount(
    h(
      'section',
      { class: 'home' },
      h('h1', {}, 'Game not found'),
      h('a', { class: 'btn btn-primary', href: '#/' }, 'Back to overview'),
    ),
  );
}

function route() {
  const [, view, rawId] = location.hash.replace(/^#/, '').split('/');
  const id = rawId ? decodeURIComponent(rawId) : null;
  const game = id ? findGame(id) : null;

  switch (view) {
    case 'play':
      return game ? renderSheet(game) : notFound();
    case 'setup':
      return game ? renderSetup(game) : notFound();
    case 'edit':
      return id && !game ? notFound() : renderEditor(game);
    default:
      return renderHome();
  }
}

async function start() {
  try {
    await loadBuiltinGames();
  } catch (err) {
    console.error(err);
  }
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

start();
