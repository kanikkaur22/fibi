import { hash } from './clone'
import { PEOPLE, PROMPTS } from './content'
import { FONT, circle, drawLogo, fit, wrap } from './draw'
import { PLAIN, drawFibi, type Design } from './fibi'
import { friendsIn, isPlayed, myCloneResult, promptIndex, type State } from './game'

// Images for Instagram stories. Every card leaves room for a sticker and never shows a friend's name or answer.
const W = 1080
const H = 1920
const SAFE = 250 // Instagram covers the top and bottom with its own buttons
const SIDE = 80
const LIME = '#c8ff5a'

export const KINDS = {
  which: { label: 'Which one’s me?', tip: 'Add a poll sticker in the empty space.' },
  meet: { label: 'Meet my fibi', tip: 'Shows off the fibi you designed.' },
  score: { label: 'My score', tip: 'How you and your fibi did that day.' },
  turn: { label: 'Your turn', tip: 'Add a question sticker so friends can answer.' },
}
export type Kind = keyof typeof KINDS
export type Card = { day: number; design: Design } & (
  | { kind: 'which'; prompt: string; a: string; b: string }
  | { kind: 'meet' }
  | { kind: 'score'; found: number; of: number; fooled?: number; friends?: number }
  | { kind: 'turn'; prompt: string; sides: [string, string] }
)

const names = new RegExp(`\\b(${Object.values(PEOPLE).map((p) => p.name).join('|')})\\b`, 'i')

/** Every card you could post, newest day first. */
export function cardsFrom(s: State): Card[] {
  const design = s.design ?? PLAIN
  const cards = Object.entries(s.days).reverse().flatMap(([key, d]): Card[] => {
    if (!d.answer) return []
    const day = Number(key)
    const base = { day, design }
    const { text: prompt, sides } = PROMPTS[promptIndex(day)]
    const found: Card[] = [{ ...base, kind: 'turn', prompt, sides }]

    const real = d.answer.text
    const fibi = d.answer.groups.map((g) => d.myClone[g]?.text).find(Boolean)
    if (s.cloneOn && fibi && !names.test(`${real} ${fibi}`)) {
      // Looks random, but a day keeps its order so the preview always matches what you posted.
      const [a, b] = hash(`card ${day} ${real} ${fibi}`) % 2 ? [real, fibi] : [fibi, real]
      found.push({ ...base, kind: 'which', prompt, a, b })
    }
    const done = d.answer.groups.filter((g) => isPlayed(d, g))
    if (done.length) {
      const friends = friendsIn(done)
      const mine = myCloneResult(s, done, day)
      found.push({ ...base, kind: 'score', found: friends.filter((p) => d.guesses[p]).length, of: friends.length, fooled: mine?.fooled.length, friends: mine?.friends.length })
    }
    return found
  })
  return [...cards, { kind: 'meet', day: s.day, design }]
}

export async function drawCard(card: Card): Promise<Blob> {
  await Promise.all([600, 800].map((weight) => document.fonts.load(`${weight} 60px ${FONT}`)))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#13231c'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'middle'
  drawLogo(ctx, SIDE, SAFE + 40, 0.36)

  if (card.kind === 'meet') {
    await fibiAt(ctx, card.design, W / 2, 830, 270)
    ctx.textAlign = 'center'
    writer(ctx, 1200)(['meet my fibi'], W / 2, 128, 800, LIME, 1.05)
    writer(ctx, 1350)(['it types like me.', 'it’s not me.'], W / 2, 56, 600, '#fff', 1.2)
  } else {
    // Looks down at the words.
    await fibiAt(ctx, card.design, W - SIDE - 105, SAFE + 155, 92, [-0.75, 0.65])
    if (card.kind === 'score') drawScore(ctx, card)
    else drawPrompt(ctx, card)
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png'))
}

function drawScore(ctx: CanvasRenderingContext2D, { found, of, fooled, friends }: Extract<Card, { kind: 'score' }>) {
  const write = writer(ctx, SAFE + 290)
  const main = fooled === undefined ? ['i found', `${found} of ${of}`, 'real friends'] : ['my fibi fooled', `${fooled} of ${friends}`, 'friends']
  write([main[0]], SIDE, 84, 800, '#fff')
  write([main[1]], SIDE, 270, 800, LIME, 1)
  write([main[2]], SIDE, 84, 800, '#fff')
  if (fooled === undefined) return
  write([' '], SIDE, 40, 600, '#fff')
  write([`and i found ${found} of ${of} real ones`], SIDE, 56, 600, '#fff')
}

function drawPrompt(ctx: CanvasRenderingContext2D, card: Extract<Card, { kind: 'which' | 'turn' }>) {
  const title = fit(ctx, card.prompt, W - SIDE * 2, 3, 800, 88, 56)
  let y = writer(ctx, SAFE + 262)(title.lines, SIDE, title.size, 800, LIME, 1.05) + 18
  y = writer(ctx, y)([card.kind === 'which' ? 'which one’s me?' : 'pick a side. defend it in one line.'], SIDE, 56, 800, '#fff', 1.15) + 34

  if (card.kind === 'turn') {
    const width = (W - SIDE * 2 - 24) / 2
    const size = Math.min(...card.sides.map((side) => fit(ctx, side, width - 56, 2, 800, 60, 36).size))
    card.sides.forEach((side, i) => {
      const x = SIDE + i * (width + 24)
      bubble(ctx, x, y, width, 190, i ? '#1f362b' : LIME)
      const lines = wrap(ctx, side, width - 56, `800 ${size}px ${FONT}`)
      ctx.textAlign = 'center'
      writer(ctx, y + (190 - lines.length * size * 1.1) / 2)(lines, x + width / 2, size, 800, i ? '#fff' : '#13231c', 1.1)
      ctx.textAlign = 'left'
    })
    return
  }

  // Both answers use the same size, so the lettering gives nothing away.
  const textX = SIDE + 142
  const textWidth = W - SIDE - 44 - textX
  const size = Math.min(...[card.a, card.b].map((text) => fit(ctx, text, textWidth, 3, 600, 58, 34).size))
  for (const [letter, text] of [['A', card.a], ['B', card.b]]) {
    const lines = wrap(ctx, text, textWidth, `600 ${size}px ${FONT}`)
    const height = Math.max(150, lines.length * size * 1.2 + 64)
    bubble(ctx, SIDE, y, W - SIDE * 2, height, '#1f362b')
    circle(ctx, SIDE + 78, y + height / 2, 40, LIME)
    ctx.textAlign = 'center'
    writer(ctx, y + height / 2 - 21)([letter], SIDE + 78, 48, 800, '#13231c', 1)
    ctx.textAlign = 'left'
    writer(ctx, y + (height - lines.length * size * 1.2) / 2)(lines, textX, size, 600, '#fff', 1.2)
    y += height + 24
  }
}

/** Writes lines downward from y, picking up where it left off. Returns where it stopped. */
function writer(ctx: CanvasRenderingContext2D, y: number) {
  return (lines: string[], x: number, size: number, weight: number, color: string, spacing = 1.1) => {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.fillStyle = color
    for (const line of lines) { ctx.fillText(line, x, y + (size * spacing) / 2); y += size * spacing }
    return y
  }
}

function bubble(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, [56, 56, 56, 14])
  ctx.fill()
}

/** Draws a fibi centered on x, y. The box is bigger than the eye so crowns and headphones fit. */
function fibiAt(ctx: CanvasRenderingContext2D, design: Design, x: number, y: number, radius: number, gaze?: [number, number]) {
  const size = radius * 3
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-12 -12 72 72">${drawFibi(design, { gaze })}</svg>`
  return new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.onload = () => { ctx.drawImage(image, x - size / 2, y - size / 2, size, size); resolve() }
    image.onerror = () => reject(new Error('fibi didn’t draw'))
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  })
}
