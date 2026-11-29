type Attr = string | number | boolean | null | undefined | EventListener
type Child = Node | string | number | null | undefined | false | Child[]

/**
 * Creates an element. `on*` attributes become listeners, non-string values are set as
 * properties when the element has one, and null, undefined and false are skipped.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue
    if (k === 'class') el.className = String(v)
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
    else if (k in el && typeof v !== 'string') Object.assign(el, { [k]: v })
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  const append = (c: Child) => {
    if (c === null || c === undefined || c === false) return
    if (Array.isArray(c)) c.forEach(append)
    else el.append(c instanceof Node ? c : String(c))
  }
  children.forEach(append)
  return el
}

/** The input element an event was dispatched on. */
export const inputOf = (e: Event) => e.target as HTMLInputElement
