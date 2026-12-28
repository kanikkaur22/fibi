import { LOGO_DOTS, LOGO_STROKES } from './brand'

// Canvas helpers shared by the clip recorder and the story card.
export const FONT = "'Bricolage Grotesque Variable', system-ui, sans-serif"
const strokes = new Path2D(LOGO_STROKES)

export function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.translate(-214, -80)
  ctx.strokeStyle = '#c8ff5a'
  ctx.lineWidth = 53
  ctx.lineCap = 'round'
  ctx.stroke(strokes)
  for (const [cx, cy, r, color] of LOGO_DOTS) circle(ctx, cx, cy, r, color ?? '#c8ff5a')
  ctx.restore()
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** Splits text into lines that fit. A word wider than the line is cut mid-word, never mid-emoji. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, font: string): string[] {
  ctx.font = font
  const fits = (s: string) => ctx.measureText(s).width <= width
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (fits(line ? `${line} ${word}` : word)) { line = line ? `${line} ${word}` : word; continue }
    if (line) lines.push(line)
    line = ''
    for (const { segment } of new Intl.Segmenter().segment(word)) {
      if (line && !fits(line + segment)) { lines.push(line); line = '' }
      line += segment
    }
  }
  return line ? [...lines, line] : lines
}

/** The biggest size, from max down to min, that keeps the text inside this many lines. */
export function fit(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number, weight: number, max: number, min: number) {
  for (let size = max; ; size -= 2) {
    const lines = wrap(ctx, text, width, `${weight} ${size}px ${FONT}`)
    if (lines.length <= maxLines || size <= min) return { size, lines }
  }
}
