import { createContext, useContext, type ReactNode } from 'react'
import type { PersonId } from './content'
import { FRIEND_FIBIS, PLAIN, drawFibi, type Design } from './fibi'

// Shared with the clip recorder, which draws the same logo onto video.
export const LOGO_STROKES = 'M284.5 333V155a48 48 0 0 1 48-48M241.5 203.5H337M416.5 213V333M498 107.5V333M704.5 213V333'
export const LOGO_DOTS: [x: number, y: number, r: number, color?: string][] = [
  [416.5, 129, 39.5], [704.5, 129, 39.5], [558, 273, 86.5], [558, 273, 35, '#fff'], [571, 264.5, 18, '#13231c'],
]

/** The fibi wordmark, drawn as thick round strokes. Takes the text color; the eye stays put. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg className={`logo ${className}`} viewBox="214 80 531 280" role="img" aria-label="fibi">
      <g fill="none" stroke="currentColor" strokeWidth="53" strokeLinecap="round">
        <path d={LOGO_STROKES} />
      </g>
      {LOGO_DOTS.map(([x, y, r, color], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={color ?? 'currentColor'} {...(i === 4 && { className: 'pupil', 'data-x': 13, 'data-y': -8.5, 'data-room': 15 })} />
      ))}
    </svg>
  )
}

/** Each friend is an eye from the logo, each with their own look. No lid = 0. */
const LOOKS: Record<PersonId, { ring: string; white: number; pupil: number; x: number; y: number; top: number; bottom: number }> = {
  maya: { ring: '#8fd12b', white: 17, pupil: 11, x: -3, y: -3, top: 0, bottom: 0 }, // taking it all in
  dev: { ring: '#55917a', white: 16, pupil: 8, x: 0, y: 3, top: 15, bottom: 0 }, // half asleep
  priya: { ring: '#86c2a1', white: 16, pupil: 7, x: 0, y: 0, top: 9, bottom: 9 }, // judging
  leo: { ring: '#b7e84f', white: 16, pupil: 6.5, x: -7, y: 5, top: 0, bottom: 0 }, // wandering off
  sam: { ring: '#6aa886', white: 19, pupil: 5, x: 0, y: 0, top: 0, bottom: 0 }, // shocked
}

export const RINGS = Object.fromEntries(Object.entries(LOOKS).map(([who, l]) => [who, l.ring])) as Record<PersonId, string>

export function Face({ who, big, shut }: { who: PersonId; big?: boolean; shut?: boolean }) {
  const l = LOOKS[who]
  return (
    <svg className={`face ${big ? 'face-big' : ''}`} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill={l.ring} />
      {shut ? (
        <path d="M12 23c5 8 19 8 24 0" fill="none" stroke="#13231c" strokeWidth="5" strokeLinecap="round" />
      ) : (
        <g className="eye">
          <circle cx="24" cy="24" r={l.white} fill="#fff" />
          <circle className="pupil" cx={24 + l.x} cy={24 + l.y} r={l.pupil} fill="#13231c" data-x={l.x} data-y={l.y} data-room={l.white - l.pupil - 1} data-lids={l.top || l.bottom ? 1 : undefined} />
          <path d={`M7.5 7.5H40.5V${7.5 + l.top}H7.5ZM7.5 40.5H40.5V${40.5 - l.bottom}H7.5Z`} fill={l.ring} />
        </g>
      )}
    </svg>
  )
}

/** Your own fibi's design, available everywhere. */
export const MyFibi = createContext<Design>(PLAIN)

/** Someone's fibi, the way they designed it. Pass `design` to preview a look nobody has yet. */
export function Fibi({ of, design, big, shut }: { of?: PersonId | 'me'; design?: Design; big?: boolean; shut?: boolean }) {
  const mine = useContext(MyFibi)
  const look = design ?? (of && of !== 'me' ? FRIEND_FIBIS[of] : mine)
  // Safe: the drawing is built only from our own fixed parts, never from anything typed.
  return <svg className={`face ${big ? 'face-big' : ''}`} viewBox="0 0 48 48" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawFibi(look, { shut }) }} />
}

const ICONS = {
  today: <><rect x="4" y="5" width="16" height="15" rx="4.5" /><path d="M8.5 3v3M15.5 3v3M12 13v.01" /></>,
  play: <><circle cx="12" cy="12" r="8.5" /><circle cx="14.5" cy="10.5" r="1.8" /></>,
  results: <path d="M5 19v-4M12 19V5M19 19v-8" />,
  chat: <path d="M12 4a8 8 0 1 1-3.700 15.100L4 20l1-4A8 8 0 0 1 12 4Z" />,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
  photo: <><rect x="3" y="6.5" width="18" height="13" rx="4" /><circle cx="12" cy="13" r="3" /><path d="M9.5 4h5" /></>,
  video: <><rect x="2.5" y="6" width="13" height="12" rx="4" /><path d="M20.5 9v6" /></>,
  sticker: <><circle cx="12" cy="12" r="9" /><path d="M8 11h8" /><path d="M14 13.5v.01" /></>,
  react: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
} satisfies Record<string, ReactNode>

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
}
