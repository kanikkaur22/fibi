import { MAX_CHARS, PROMPTS, type Side } from './content.ts'

/** Small stable hash. Gives us "random" choices that survive a page refresh. */
export function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

const FILLERS = ['lol', 'lmao', 'omg', 'bro', 'ngl', 'fr', 'literally', 'honestly', 'bestie', 'idk', 'tbh']
// One or more emoji in a row, keeping skin tones and joined emoji (like families) whole.
const EMOJI = /(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)+/gu

/**
 * The offline "fibi (demo mode)": takes a prewritten line for today's prompt and
 * dresses it up to match how you type. Past answers only shape the style.
 */
export function practiceClone(opts: {
  prompt: number
  side: Side
  past: string[]
  /** 0 for your first group, 1 for the second, so each group's clone differs. */
  variant: number
  isUsed: (line: string) => boolean
  isBanned: (line: string) => boolean
}): string | null {
  const byLength = practiceLines(PROMPTS[opts.prompt].practice[opts.side], opts.past).map((l) => l.text).filter((line) => !opts.isBanned(line))
  const fresh = byLength.filter((line) => !opts.isUsed(line))
  const pool = fresh.length ? fresh : byLength
  return pool.length ? pool[opts.variant % pool.length] : null
}

/** Every ready-made line for a side, restyled to sound like you. Closest to your usual length first. */
export function practiceLines(lines: string[], past: string[]): { base: number; text: string }[] {
  const averageLength = past.reduce((sum, p) => sum + p.length, 0) / Math.max(1, past.length)
  return lines
    .map((line, base) => ({ base, line }))
    .sort((a, b) => Math.abs(a.line.length - averageLength) - Math.abs(b.line.length - averageLength))
    .map(({ base, line }) => ({ base, text: matchStyle(line, past) }))
}

function matchStyle(line: string, past: string[]): string {
  const most = (test: (p: string) => boolean) => past.filter(test).length > past.length / 2
  const hasLetters = past.filter((p) => /[a-z]/i.test(p))
  const mostLettered = (test: (p: string) => boolean) => hasLetters.filter(test).length > hasLetters.length / 2

  let out = line
  if (mostLettered((p) => p === p.toUpperCase())) out = out.toUpperCase()
  else if (mostLettered((p) => /^[^A-Za-z]*[a-z]/.test(p))) {
    out = out.toLowerCase()
    // iPhone autocorrect turns "i" into "I" even for people who type in lowercase.
    if (past.some((p) => /\bI\b/.test(p)) && !past.some((p) => /\bi\b/.test(p))) out = out.replace(/\bi\b/g, 'I')
  }

  if (most((p) => p.endsWith('!'))) out = out.replace(/\.$/, '!')
  else if (!most((p) => /[.!?]$/.test(p))) out = out.replace(/\.$/, '')

  const typesDont = past.some((p) => /\b(dont|cant|wont|im|ive|thats|its|didnt|youre)\b/i.test(p))
  if (typesDont && !past.some((p) => /['’]/.test(p))) out = out.replace(/’/g, '')
  // iPhones type curly apostrophes, laptops type straight ones. Using the wrong one is a giveaway.
  else if (past.some((p) => p.includes("'")) && !past.some((p) => p.includes('’'))) out = out.replace(/’/g, "'")

  // Say it about as often as they do. A "lol" on every single line is how you spot a fibi.
  const sometimes = (often: number, what: string) => often >= 1 / 3 && hash(`${what} ${line}`) % 100 < Math.min(often, 0.6) * 100
  const share = (f: string) => past.filter((p) => new RegExp(`\\b${f}\\b`, 'i').test(p)).length / past.length
  const filler = FILLERS.find((f) => sometimes(share(f), f))
  const withFiller = filler ? `${out} ${out === out.toUpperCase() ? filler.toUpperCase() : filler}` : out
  // "ends here. lol" reads wrong, so only add a filler when there is no full stop.
  if (!/[.!?]$/.test(out) && withFiller.length <= MAX_CHARS) out = withFiller

  // Their latest emoji, repeated as many times as they repeat it.
  const withEmoji = past.filter((p) => p.match(EMOJI))
  const emoji = sometimes(withEmoji.length / past.length, 'emoji') && withEmoji.at(-1)?.match(EMOJI)?.at(-1)
  if (emoji && out.length + emoji.length < MAX_CHARS) out = `${out} ${emoji}`
  return out
}

/** True when a clone line lifts a whole phrase (four words in a row) from a past answer. */
export function copiesPhrase(line: string, past: string[]): boolean {
  const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean)
  const mine = words(line)
  return past.some((p) => {
    const old = ` ${words(p).join(' ')} `
    if (old.trim() && old.trim() === mine.join(' ')) return true
    return mine.some((_, i) => i + 4 <= mine.length && old.includes(` ${mine.slice(i, i + 4).join(' ')} `))
  })
}
