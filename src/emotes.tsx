import { useContext } from 'react'
import { MyFibi, RINGS } from './brand'
import { COLORS } from './fibi'
import type { Who } from './game'

// fibi's own emoji. Each is drawn on the eye from the logo, tinted to match a friend.
const DARK = '#13231c'
const white = (r = 16) => `<circle cx="24" cy="24" r="${r}" fill="#fff"/>`
const dot = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${DARK}"/>`

const ART = {
  'side-eye': { label: 'Side-eye', draw: (ring: string) => `${white(17)}${dot(33, 25, 7.5)}<path d="M5 5H43V19L5 16Z" fill="${ring}" clip-path="url(#eye)"/><path d="M9 15.5 39 18.5" stroke="${DARK}" stroke-width="3.5" stroke-linecap="round"/>` },
  shook: { label: 'Shook', draw: () => `${white(20)}${dot(24, 24, 4)}<path d="M41 3c4 5 5 7 5 9a5 5 0 0 1-10 0c0-2 1-4 5-9Z" fill="#7cc9ff"/>` },
  crying: { label: 'Crying', draw: (ring: string) => `${white()}${dot(24, 25, 9)}<circle cx="21" cy="21.5" r="3" fill="#fff"/><path d="M6 5H42V18L24 11 6 18Z" fill="${ring}" clip-path="url(#eye)"/><path d="M11 30c-5 7-6 9-6 12a5.5 5.5 0 0 0 11 0c0-3-1-6-5-12ZM37 30c-4 6-5 9-5 12a5.5 5.5 0 0 0 11 0c0-3-1-5-6-12Z" fill="#7cc9ff"/>` },
  dead: { label: 'Dead', draw: () => `${white()}<path d="M17 17 31 31M31 17 17 31" stroke="${DARK}" stroke-width="5.5" stroke-linecap="round"/>` },
  obsessed: { label: 'Obsessed', draw: () => `${white(18)}<path d="M24 36C10 27 13 15 19.5 15c2.5 0 4 1.5 4.5 3 .5-1.5 2-3 4.5-3C35 15 38 27 24 36Z" fill="#ff5c8a"/>` },
  sus: { label: 'Sus', draw: (ring: string) => `${white(18)}${dot(18, 24, 7)}<path d="M4 4H44V19H4ZM4 44H44V29H4Z" fill="${ring}" clip-path="url(#eye)"/><path d="M8 19H40M8 29H40" stroke="${DARK}" stroke-width="3" stroke-linecap="round"/>` },
} satisfies Record<string, { label: string; draw: (ring: string) => string }>

export type EmoteId = keyof typeof ART
export const EMOTES = Object.keys(ART) as EmoteId[]
export const emoteLabel = (id: EmoteId) => ART[id].label

/** As an image address, so the page and the clip recorder can both use it. */
export function emoteSrc(id: EmoteId, ring: string) {
  // Drawn at 192px so it stays sharp when it's blown up in clips.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48" fill="none"><clipPath id="eye"><circle cx="24" cy="24" r="23.5"/></clipPath><circle cx="24" cy="24" r="23.5" fill="${ring}"/>${ART[id].draw(ring)}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** Decorative by default. Buttons around it carry the name. */
export function Emote({ id, who, ring, alt = '' }: { id: EmoteId; who: Who; ring?: string; alt?: string }) {
  const mine = useContext(MyFibi)
  return <img className="emote" src={emoteSrc(id, ring ?? (who === 'me' ? COLORS[mine.color] : RINGS[who]))} alt={alt} draggable={false} />
}
