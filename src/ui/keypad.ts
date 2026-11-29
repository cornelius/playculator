import { GLYPH } from './glyphs'

/**
 * A number pad floating at the bottom of the screen. Score inputs get
 * inputmode="none", so touch devices never open the system keyboard;
 * physical keyboards keep working.
 */

const MAX_LENGTH = 7

export interface KeypadOptions {
  negative: boolean
  decimal: boolean
  title: string
  hint: string
}

export interface Keypad {
  attach(input: HTMLInputElement, options: KeypadOptions): void
  /** Order of inputs for next/previous navigation. */
  setInputs(list: HTMLInputElement[]): void
  hide(): void
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  e.className = className
  if (text !== undefined) e.textContent = text
  return e
}

type Key = 'back' | 'prev' | 'next' | 'sign' | 'dec' | 'done' | `${number}`

const LAYOUT: [Key, string, string?][] = [
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['back', GLYPH.backspace, 'Delete'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6'],
  ['prev', GLYPH.up, 'Previous field'],
  ['7', '7'],
  ['8', '8'],
  ['9', '9'],
  ['next', GLYPH.down, 'Next field'],
  ['sign', GLYPH.plusMinus, 'Toggle minus'],
  ['0', '0'],
  ['dec', ',', 'Decimal separator'],
  ['done', GLYPH.check, 'Done'],
]

export function createKeypad(host: HTMLElement): Keypad {
  const root = el('div', 'keypad')
  root.hidden = true
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', 'Number pad')

  const header = el('div', 'keypad-header')
  const title = el('div', 'keypad-title')
  const titleMain = el('span', 'keypad-title-main')
  const titleHint = el('span', 'keypad-title-hint')
  title.append(titleMain, titleHint)
  const toggle = el('button', 'keypad-toggle')
  toggle.type = 'button'
  header.append(title, toggle)

  const grid = el('div', 'keypad-grid')
  let signKey: HTMLButtonElement | null = null
  let decKey: HTMLButtonElement | null = null
  for (const [key, label, aria] of LAYOUT) {
    const b = el('button', `key key-${/^\d$/.test(key) ? 'digit' : key}`, label)
    b.type = 'button'
    b.dataset.key = key
    if (aria) b.setAttribute('aria-label', aria)
    if (key === 'sign') signKey = b
    if (key === 'dec') decKey = b
    grid.append(b)
  }
  root.append(header, grid)
  host.append(root)

  const options = new WeakMap<HTMLInputElement, KeypadOptions>()
  let inputs: HTMLInputElement[] = []
  let active: HTMLInputElement | null = null
  /** The first key press replaces the current value. */
  let fresh = false
  let collapsed = false

  function setValue(input: HTMLInputElement, v: string) {
    input.value = v
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  function press(key: string) {
    const input = active
    if (!input) return
    const v = input.value
    switch (key) {
      case 'back':
        setValue(input, fresh ? '' : v.slice(0, -1))
        break
      case 'sign':
        if (!options.get(input)?.negative) return
        setValue(input, v.startsWith('-') ? v.slice(1) : `-${v}`)
        break
      case 'dec':
        if (!options.get(input)?.decimal) return
        if (fresh || v === '' || v === '-') setValue(input, `${v === '-' && !fresh ? '-' : ''}0,`)
        else if (!/[.,]/.test(v)) setValue(input, `${v},`)
        break
      case 'prev':
      case 'next': {
        const next = inputs[inputs.indexOf(input) + (key === 'next' ? 1 : -1)]
        if (next) next.focus()
        else if (key === 'next') dismiss()
        return
      }
      case 'done':
        dismiss()
        return
      default:
        if (fresh) setValue(input, key)
        else if (v.replace('-', '').length < MAX_LENGTH) setValue(input, v === '0' ? key : v + key)
    }
    fresh = false
  }

  const buttonOf = (e: Event) =>
    e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button') : null

  function activate(b: HTMLButtonElement) {
    if (b === toggle) setCollapsed(!collapsed)
    else press(b.dataset.key ?? '')
  }

  // Acting on pointerdown and suppressing the default keeps focus on the input,
  // so the system keyboard never opens.
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    const b = buttonOf(e)
    if (!b || b.disabled) return
    b.classList.add('pressed')
    setTimeout(() => b.classList.remove('pressed'), 120)
    activate(b)
  })
  root.addEventListener('mousedown', (e) => e.preventDefault())
  root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })
  // A click with detail 0 comes from the keyboard, not a pointer.
  root.addEventListener('click', (e) => {
    const b = buttonOf(e)
    if (b && e.detail === 0) activate(b)
  })

  function setCollapsed(value: boolean) {
    collapsed = value
    root.classList.toggle('collapsed', collapsed)
    grid.hidden = collapsed
    toggle.textContent = collapsed ? GLYPH.triangleUp : GLYPH.triangleDown
    toggle.setAttribute('aria-label', collapsed ? 'Show number pad' : 'Hide number pad')
    toggle.setAttribute('aria-expanded', String(!collapsed))
    layoutChanged()
  }

  function layoutChanged() {
    const height = root.hidden ? 0 : root.offsetHeight
    document.documentElement.style.setProperty('--keypad-h', `${height}px`)
    if (active) reveal(active)
  }

  function reveal(input: HTMLInputElement) {
    const r = input.getBoundingClientRect()
    const pad = root.hidden ? 0 : root.offsetHeight
    const style = getComputedStyle(document.documentElement)
    let topLimit = Number.parseFloat(style.getPropertyValue('--sticky-top')) || 0
    // The player-name row is sticky only when the table does not scroll horizontally.
    const thead = input.closest('table')?.tHead
    if (thead && !input.closest('.scroll-x')) topLimit += thead.offsetHeight
    const bottomLimit = window.innerHeight - pad - 12
    if (r.bottom > bottomLimit) window.scrollBy({ top: r.bottom - bottomLimit, behavior: 'smooth' })
    else if (r.top < topLimit + 8)
      window.scrollBy({ top: r.top - topLimit - 8, behavior: 'smooth' })
  }

  function show(input: HTMLInputElement) {
    const opt = options.get(input)
    active = input
    fresh = input.value !== ''
    titleMain.textContent = opt?.title ?? ''
    titleHint.textContent = opt?.hint ?? ''
    for (const [key, used] of [
      [signKey, opt?.negative],
      [decKey, opt?.decimal],
    ] as const) {
      if (!key) continue
      key.disabled = !used
      key.classList.toggle('unused', !used)
    }
    root.hidden = false
    setCollapsed(false)
  }

  function hide() {
    active = null
    root.hidden = true
    layoutChanged()
  }

  /** Closes the keypad and drops focus, whether it is on the input or on a keypad button. */
  function dismiss() {
    const input = active
    hide()
    input?.blur()
    const focused = document.activeElement
    if (focused instanceof HTMLElement && root.contains(focused)) focused.blur()
  }

  // Keyboard users can tab from an input into the keypad, so it hides only once
  // focus has left both.
  function hideIfFocusLeft() {
    setTimeout(() => {
      const focused = document.activeElement
      const onInput = focused instanceof HTMLInputElement && options.has(focused)
      if (!onInput && !root.contains(focused)) hide()
    }, 0)
  }
  root.addEventListener('focusout', hideIfFocusLeft)

  return {
    attach(input, opt) {
      options.set(input, opt)
      input.setAttribute('inputmode', 'none')
      input.addEventListener('focus', () => show(input))
      input.addEventListener('blur', hideIfFocusLeft)
      input.addEventListener('keydown', (e) => {
        // Enter may already have moved focus to the next field; leave that field's replace mode.
        if (document.activeElement !== input) return
        if (fresh && e.key.length === 1 && !e.ctrlKey && !e.metaKey) input.select()
        fresh = false
      })
    },
    setInputs(list) {
      inputs = list
    },
    hide,
  }
}
