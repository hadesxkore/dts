// html2canvas 1.x cannot read modern CSS colour functions (oklch, oklab, lab,
// lch, color()), which Tailwind v4 and the theme use. The PDF/print capture used
// to blank them all to black, so the print did not look like the preview.
//
// inlineCaptureColors() runs in html2canvas' `onclone`: for every element it
// takes the colour the browser actually computed and writes it back as plain
// rgb()/rgba(), so the captured page has exactly the colours shown on screen.

const COLOR_FN_RE = /\b(?:oklch|oklab|lab|lch|color)\([^()]*\)/gi
const HAS_COLOR_FN_RE = /\b(?:oklch|oklab|lab|lch|color)\(/i

const COLOR_PROPS = [
  "color",
  "background-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "text-decoration-color",
  "-webkit-text-stroke-color",
  "fill",
  "stroke",
  "box-shadow",
  "text-shadow",
] as const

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

  let out = "#000000"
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
 * Use inside html2canvas `onclone(doc, el)`, before anything else touches the
 * clone. Pass the cloned element to limit the work to the captured page.
 */
export function inlineCaptureColors(clonedDoc: Document, root?: Element): void {
  const win = clonedDoc.defaultView
  if (!win) return

  const scope: ParentNode = root ?? clonedDoc.body
  const elements = [
    ...(root ? [root] : []),
    ...Array.from(scope.querySelectorAll("*")),
  ] as Array<HTMLElement | SVGElement>

  elements.forEach((el) => {
    if (!el.style) return
    const computed = win.getComputedStyle(el)
    for (const prop of COLOR_PROPS) {
      const value = computed.getPropertyValue(prop)
      if (value && HAS_COLOR_FN_RE.test(value)) {
        el.style.setProperty(prop, value.replace(COLOR_FN_RE, (m) => cssColorToRgb(m)))
      }
    }
  })
}
