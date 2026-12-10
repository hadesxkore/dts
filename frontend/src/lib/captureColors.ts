// html2canvas 1.x cannot read modern CSS colour functions (oklch, oklab, lab,
// lch, color(), color-mix()), which Tailwind v4 and the theme use. It throws
// "Attempting to parse an unsupported color function" and the export fails.
//
// inlineCaptureColors() runs in html2canvas' `onclone`: for every element of the
// captured page it checks EVERY computed property (not a fixed list: gradients,
// shadows, carets, pseudo-element copies… all count), and writes any value that
// uses one of those functions back as plain rgb()/rgba(), so the captured page
// keeps exactly the colours shown on screen.

const COLOR_FN_START_RE = /(?<![\w-])(?:oklch|oklab|lab|lch|color|color-mix)\(/gi
const HAS_COLOR_FN_RE = /(?<![\w-])(?:oklch|oklab|lab|lch|color|color-mix)\(/i
// Gradient interpolation hints such as "in oklab" / "in oklch longer hue".
const INTERPOLATION_RE = /\s+in\s+(?:oklch|oklab|lab|lch|srgb(?:-linear)?|display-p3|hsl|hwb|xyz(?:-d50|-d65)?)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/gi

const cache = new Map<string, string>()
let ctx: CanvasRenderingContext2D | null | undefined

/** Converts one CSS colour (any syntax the browser knows) to rgb()/rgba(). */
export function cssColorToRgb(color: string): string {
  const key = color.trim()
  const hit = cache.get(key)
  if (hit) return hit

  if (ctx === undefined) {
    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    ctx = canvas.getContext("2d", { willReadFrequently: true })
  }

  let out = "rgb(0, 0, 0)"
  if (ctx) {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = "#000000"
    ctx.fillStyle = key // ignored by the canvas if it is not a valid colour
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    out = a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`
  }

  cache.set(key, out)
  return out
}

/**
 * Replaces every modern colour function in a CSS text with rgb()/rgba().
 * Handles nested parentheses, e.g. `oklch(0.5 0.1 calc(200 + 10))`.
 */
export function replaceColorFunctions(text: string): string {
  if (!HAS_COLOR_FN_RE.test(text)) return text
  let out = ""
  let last = 0
  COLOR_FN_START_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = COLOR_FN_START_RE.exec(text))) {
    const start = m.index
    let i = start + m[0].length
    let depth = 1
    while (i < text.length && depth > 0) {
      const ch = text[i]
      if (ch === "(") depth++
      else if (ch === ")") depth--
      i++
    }
    out += text.slice(last, start) + cssColorToRgb(text.slice(start, i))
    last = i
    COLOR_FN_START_RE.lastIndex = i
  }
  out += text.slice(last)
  return out.replace(INTERPOLATION_RE, "")
}

/**
 * Use inside html2canvas `onclone(doc, el)`, before anything else touches the
 * clone. Pass the cloned element to limit the work to the captured page.
 */
export function inlineCaptureColors(clonedDoc: Document, root?: Element): void {
  const win = clonedDoc.defaultView
  if (!win) return

  const scope: ParentNode = root ?? clonedDoc.body
  // html2canvas also parses the background colour of <html> and <body>
  // (parseBackgroundColor), even when only a page inside them is captured.
  const elements = Array.from(
    new Set([
      clonedDoc.documentElement,
      clonedDoc.body,
      ...(root ? [root] : []),
      ...Array.from(scope.querySelectorAll("*")),
    ]),
  ).filter(Boolean) as Array<HTMLElement | SVGElement>

  // Read everything first, then write, so the browser does not re-compute
  // styles between elements.
  const writes: Array<[HTMLElement | SVGElement, string, string]> = []
  for (const el of elements) {
    if (!el.style) continue
    const computed = win.getComputedStyle(el)
    for (let i = 0; i < computed.length; i++) {
      const prop = computed[i]
      if (prop.startsWith("--")) continue
      const value = computed.getPropertyValue(prop)
      if (value && HAS_COLOR_FN_RE.test(value)) writes.push([el, prop, replaceColorFunctions(value)])
    }
  }
  for (const [el, prop, value] of writes) el.style.setProperty(prop, value, "important")
}
