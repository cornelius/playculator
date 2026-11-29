// Built-in numeric keypad that floats at the bottom of the screen.
// Score inputs use inputmode="none", so the system keyboard stays hidden on touch devices;
// physical keyboards keep working as usual.

const MAX_LENGTH = 7;

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function createKeypad() {
  const root = el('div', 'keypad');
  root.hidden = true;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Number pad');

  const header = el('div', 'keypad-header');
  const title = el('div', 'keypad-title');
  const titleMain = el('span', 'keypad-title-main');
  const titleHint = el('span', 'keypad-title-hint');
  title.append(titleMain, titleHint);
  const toggle = el('button', 'keypad-toggle');
  toggle.type = 'button';
  header.append(title, toggle);

  const grid = el('div', 'keypad-grid');
  const keys = {};
  const layout = [
    ['1', '1'], ['2', '2'], ['3', '3'], ['back', '⌫', 'Delete'],
    ['4', '4'], ['5', '5'], ['6', '6'], ['prev', '↑', 'Previous field'],
    ['7', '7'], ['8', '8'], ['9', '9'], ['next', '↓', 'Next field'],
    ['sign', '±', 'Toggle minus'], ['0', '0'], ['dec', ',', 'Decimal separator'], ['done', '✓', 'Done'],
  ];
  for (const [key, label, aria] of layout) {
    const b = el('button', `key key-${/^\d$/.test(key) ? 'digit' : key}`, label);
    b.type = 'button';
    b.dataset.key = key;
    if (aria) b.setAttribute('aria-label', aria);
    keys[key] = b;
    grid.append(b);
  }
  root.append(header, grid);
  document.body.append(root);

  const options = new WeakMap(); // input → { negative, title, hint }
  let inputs = [];
  let active = null;
  let fresh = false; // first key press replaces the current value
  let collapsed = false;

  function setValue(v) {
    active.value = v;
    active.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function press(key) {
    if (!active) return;
    const v = active.value;
    switch (key) {
      case 'back':
        setValue(fresh ? '' : v.slice(0, -1));
        break;
      case 'sign':
        if (!options.get(active)?.negative) return;
        // Changing the sign keeps the current value (replace mode only applies to digits).
        setValue(v.startsWith('-') ? v.slice(1) : `-${v}`);
        break;
      case 'dec':
        if (fresh || v === '' || v === '-') setValue(`${v === '-' && !fresh ? '-' : ''}0,`);
        else if (!/[.,]/.test(v)) setValue(`${v},`);
        break;
      case 'prev':
      case 'next': {
        const next = inputs[inputs.indexOf(active) + (key === 'next' ? 1 : -1)];
        if (next) next.focus();
        else if (key === 'next') dismiss();
        return;
      }
      case 'done':
        dismiss();
        return;
      default:
        if (fresh) setValue(key);
        else if (v.replace('-', '').length < MAX_LENGTH) setValue(v === '0' ? key : v + key);
    }
    fresh = false;
  }

  // Act on pointerdown and suppress the default, so the input keeps focus
  // (and the system keyboard never opens).
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    b.classList.add('pressed');
    setTimeout(() => b.classList.remove('pressed'), 120);
    if (b === toggle) setCollapsed(!collapsed);
    else press(b.dataset.key);
  });
  root.addEventListener('mousedown', (e) => e.preventDefault());
  root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  // Keyboard activation of keypad buttons (no pointer involved).
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || e.detail !== 0) return;
    if (b === toggle) setCollapsed(!collapsed);
    else press(b.dataset.key);
  });

  function setCollapsed(value) {
    collapsed = value;
    root.classList.toggle('collapsed', collapsed);
    grid.hidden = collapsed;
    toggle.textContent = collapsed ? '▴' : '▾';
    toggle.setAttribute('aria-label', collapsed ? 'Show number pad' : 'Hide number pad');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    layoutChanged();
  }

  function layoutChanged() {
    const height = root.hidden ? 0 : root.offsetHeight;
    document.documentElement.style.setProperty('--keypad-h', `${height}px`);
    if (active) revealActive();
  }

  function revealActive() {
    const r = active.getBoundingClientRect();
    const pad = root.hidden ? 0 : root.offsetHeight;
    let topLimit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sticky-top')) || 0;
    // The sticky player-name row covers the area right below the top bar
    // (it is only sticky when the table does not scroll horizontally).
    const thead = active.closest('table')?.tHead;
    if (thead && !active.closest('.scroll-x')) topLimit += thead.offsetHeight;
    const bottomLimit = window.innerHeight - pad - 12;
    if (r.bottom > bottomLimit) window.scrollBy({ top: r.bottom - bottomLimit, behavior: 'smooth' });
    else if (r.top < topLimit + 8) window.scrollBy({ top: r.top - topLimit - 8, behavior: 'smooth' });
  }

  function show(input) {
    const opt = options.get(input) || {};
    active = input;
    fresh = input.value !== '';
    titleMain.textContent = opt.title || '';
    titleHint.textContent = opt.hint || '';
    keys.sign.disabled = !opt.negative;
    root.hidden = false;
    setCollapsed(false);
  }

  function hide() {
    active = null;
    root.hidden = true;
    layoutChanged();
  }

  /** Close the keypad and drop focus, whether it is on the input or on a keypad button. */
  function dismiss() {
    const input = active;
    hide();
    input?.blur();
    if (root.contains(document.activeElement)) document.activeElement.blur();
  }

  // Hide once focus has left both the score inputs and the keypad itself
  // (keyboard users can tab from an input into the keypad buttons).
  function hideIfFocusLeft() {
    setTimeout(() => {
      const el = document.activeElement;
      if (!options.has(el) && !root.contains(el)) hide();
    }, 0);
  }
  root.addEventListener('focusout', hideIfFocusLeft);

  return {
    /** Attach the keypad to a score input. */
    attach(input, opt) {
      options.set(input, opt);
      input.setAttribute('inputmode', 'none');
      input.addEventListener('focus', () => show(input));
      // Moving to another score input or into the keypad keeps the keypad open.
      input.addEventListener('blur', hideIfFocusLeft);
      // Typing on a physical keyboard ends "replace on first key" mode.
      input.addEventListener('keydown', (e) => {
        // Enter may already have moved focus to the next field (handled first in app.js);
        // don't clear that field's replace mode.
        if (document.activeElement !== input) return;
        if (fresh && e.key.length === 1 && !e.ctrlKey && !e.metaKey) input.select();
        fresh = false;
      });
    },
    /** Order of inputs for next/previous navigation. */
    setInputs(list) {
      inputs = list;
    },
    hide,
  };
}
