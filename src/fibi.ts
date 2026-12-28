import type { PersonId } from './content'

// What a fibi can look like. Everything is drawn in a 48x48 box as SVG text, so the page and the story cards share it.
const DARK = '#13231c'

export const COLORS = {
  lime: '#c8ff5a', mint: '#74e8bd', sky: '#7cc9ff', lilac: '#c3a6ff', pink: '#ff8fc0', red: '#ff7566', orange: '#ffb057', yellow: '#ffe45c',
}

type Eye = { label: string; white: number; pupil: number; x: number; y: number; lids?: (color: string) => string; heart?: boolean }
const line = (d: string, width = 3) => `<path d="${d}" fill="none" stroke="${DARK}" stroke-width="${width}" stroke-linecap="round"/>`

export const EYES = {
  wide: { label: 'Wide awake', white: 16, pupil: 8.5, x: 5.5, y: -3.5 },
  side: { label: 'Side-eye', white: 16, pupil: 7.5, x: 7, y: 2, lids: (c) => `<path d="M7.5 7.5H40.5V20L7.5 15Z" fill="${c}"/>${line('M9.5 15.5 38.5 19.7')}` },
  sleepy: { label: 'Sleepy', white: 16, pupil: 8, x: 0, y: 4, lids: (c) => `<path d="M7.5 7.5H40.5V23H7.5Z" fill="${c}"/>${line('M9 23H39')}` },
  judging: { label: 'Judging', white: 16, pupil: 7, x: 0, y: 0, lids: (c) => `<path d="M7.5 7.5H40.5V18H7.5ZM7.5 40.5H40.5V30H7.5Z" fill="${c}"/>${line('M9 18H39M9 30H39')}` },
  shook: { label: 'Shook', white: 19.5, pupil: 4.5, x: 0, y: 0 },
  love: { label: 'In love', white: 17.5, pupil: 11, x: 0, y: 0, heart: true },
} satisfies Record<string, Eye>

export const EXTRAS = {
  none: { label: 'Nothing', draw: () => '' },
  lashes: { label: 'Lashes', draw: (c: string) => `<path d="M6 8 1 3M14 2.5 11.5-4M24 0V-7M34 2.5 36.5-4M42 8 47 3" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>` },
  crown: { label: 'Crown', draw: () => '<path d="M10 5 7-9 16.5-3 24-12 31.5-3 41-9 38 5Q24-1 10 5Z" fill="#ffd23f" stroke="#ffd23f" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="-3.5" r="2.2" fill="#ff5c8a"/>' },
  bow: { label: 'Bow', draw: () => '<path d="M36 3 25.5-3.500V9.500ZM36 3 46.5-3.500V9.500Z" fill="#ff5c8a" stroke="#ff5c8a" stroke-width="3" stroke-linejoin="round"/><circle cx="36" cy="3" r="4" fill="#ffc2d6"/>' },
  monocle: { label: 'Monocle', draw: () => '<circle cx="24" cy="24" r="19.5" fill="none" stroke="#ffd23f" stroke-width="3"/><path d="M42 31Q50 38 46 49" fill="none" stroke="#ffd23f" stroke-width="2" stroke-linecap="round"/>' },
  // Pushed up on the forehead, so every eye still shows.
  sunglasses: { label: 'Sunglasses', draw: () => `<path d="M20 0H28" stroke="#f3f7ef" stroke-width="3.5"/><path d="M2-5H21V0A8 8 0 0 1 13 8H10A8 8 0 0 1 2 0ZM27-5H46V0A8 8 0 0 1 38 8H35A8 8 0 0 1 27 0Z" fill="${DARK}" stroke="#f3f7ef" stroke-width="3" stroke-linejoin="round"/><path d="M8 3 12-1M33 3 37-1" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>` },
  beanie: { label: 'Beanie', draw: () => '<path d="M4 8C5-10 43-10 44 8Z" fill="#4f6bff"/><circle cx="24" cy="-7" r="4.5" fill="#f3f7ef"/><rect x="0" y="4" width="48" height="9.5" rx="4.75" fill="#f3f7ef"/>' },
  halo: { label: 'Halo', draw: () => '<ellipse cx="24" cy="-6" rx="15" ry="4" fill="none" stroke="#fff3b0" stroke-width="3.5"/>' },
  headphones: { label: 'Headphones', draw: () => '<path d="M-1 24A25 25 0 0 1 49 24" fill="none" stroke="#f3f7ef" stroke-width="4"/><rect x="-6" y="17" width="9" height="17" rx="4.5" fill="#f3f7ef"/><rect x="45" y="17" width="9" height="17" rx="4.5" fill="#f3f7ef"/>' },
}

export type Design = { color: keyof typeof COLORS; eye: keyof typeof EYES; extra: keyof typeof EXTRAS }
export const PLAIN: Design = { color: 'lime', eye: 'wide', extra: 'none' }

/** Your friends designed theirs too. */
export const FRIEND_FIBIS: Record<PersonId, Design> = {
  maya: { color: 'orange', eye: 'side', extra: 'monocle' },
  dev: { color: 'sky', eye: 'sleepy', extra: 'headphones' },
  priya: { color: 'lilac', eye: 'judging', extra: 'crown' },
  leo: { color: 'yellow', eye: 'love', extra: 'bow' },
  sam: { color: 'red', eye: 'shook', extra: 'lashes' },
}

/** The drawing, without its <svg> wrapper. `gaze` points the pupil somewhere, from -1 to 1 each way. */
export function drawFibi({ color, eye, extra }: Design, { shut = false, gaze }: { shut?: boolean; gaze?: [number, number] } = {}) {
  const fill = COLORS[color]
  const e: Eye = EYES[eye]
  const room = e.white - e.pupil - 1
  const [x, y] = gaze ? [gaze[0] * room, gaze[1] * room] : [e.x, e.y]
  const follow = `class="pupil" data-x="${x}" data-y="${y}" data-room="${room}"${e.lids ? ' data-lids="1"' : ''}`
  const pupil = e.heart
    ? `<path ${follow} transform="translate(${x} ${y})" d="M24 35C11 27 13.5 16 19.5 16c2.5 0 4 1.5 4.5 3 .5-1.5 2-3 4.5-3C34.5 16 37 27 24 35Z" fill="#ff5c8a"/>`
    : `<circle ${follow} cx="${24 + x}" cy="${24 + y}" r="${e.pupil}" fill="${DARK}"/>`
  const face = shut
    ? line('M12 23c5 8 19 8 24 0', 5)
    : `<g class="eye"><circle cx="24" cy="24" r="${e.white}" fill="#fff"/>${pupil}${e.lids?.(fill) ?? ''}</g>`
  return `<circle cx="24" cy="24" r="24" fill="${fill}"/>${face}${EXTRAS[extra].draw(fill)}`
}
