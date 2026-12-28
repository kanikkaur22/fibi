import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Face, Fibi, Logo } from './brand'
import { MAX_CHARS, PEOPLE, VOICES, type Line, type PersonId, type Side } from './content'
import { hash } from './clone'
import { EMOTES, Emote, emoteLabel, type EmoteId } from './emotes'
import { quipIndex } from './game'
import { GUESS_SECONDS, useCountdown } from './timer'

/** Header with the logo. Takes focus when a screen opens so keyboard and screen-reader users land in the right place. */
export function Hero({ kicker, title, bigLogo, children }: { kicker: string; title: string; bigLogo?: boolean; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [title, kicker])
  return (
    <header className={`hero ${bigLogo ? 'hero-big' : ''}`}>
      <div className="topline"><Logo /><p className="kicker">{kicker}</p></div>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
    </header>
  )
}

/** Pick a side, write one line. Used for the daily prompt and the three starters. */
export function AnswerForm({ sides, button, extra, canPost = true, onPost }: {
  sides: [string, string]; button: string; extra?: ReactNode; canPost?: boolean
  onPost: (side: Side, text: string) => void
}) {
  const [side, setSide] = useState<Side | null>(null)
  const [text, setText] = useState('')
  const ready = side !== null && text.trim() !== '' && canPost
  const post = () => { if (ready) onPost(side, text.trim()) }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); post() }}>
      <div className="sides" role="group" aria-label="Pick a side">
        {sides.map((label, i) => (
          <button key={label} type="button" className="side" aria-pressed={side === i} onClick={() => setSide(i as Side)}>{label}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="answer">Defend it in one line</label>
        <textarea
          id="answer" rows={2} maxLength={MAX_CHARS} value={text} enterKeyHint="send"
          placeholder="type it how you’d text it"
          onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); post() } }}
        />
        <span className="count" aria-hidden="true">{text.length}/{MAX_CHARS}</span>
      </div>
      {extra}
      <button className="big" disabled={!ready}>{button}</button>
    </form>
  )
}

/** Shuffled, but the same after a refresh. */
export const answerOrder = (person: PersonId, seed: string) =>
  hash(`order ${person} ${seed}`) % 2 ? (['real', 'clone'] as const) : (['clone', 'real'] as const)

/** One friend, two answers. Tap the real one before time runs out. Without `clock` there's no limit. */
export function GuessRound({ person, line, sideLabel, seed, next, clock, teach, onGuess, onNext, onEmoji }: {
  person: PersonId; line: Line; sideLabel: string; seed: string; next: string
  clock?: 'running' | 'paused'
  /** The very first round. The screen already says what to do, so don't say it twice. */
  teach?: boolean
  onGuess: (correct: boolean, late?: boolean) => void; onNext: () => void; onEmoji?: (emoji: EmoteId) => void
}) {
  const [picked, setPicked] = useState<'real' | 'clone' | 'late' | null>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!picked) return
    // iPhones don't scroll to a focused button, so do it ourselves or the way forward stays off screen.
    nextButton.current?.focus({ preventScroll: true })
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    nextButton.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [picked])

  const { name } = PEOPLE[person]
  const order = answerOrder(person, seed)
  const correct = picked === 'real'
  const quips = VOICES[person][correct ? 'caught' : picked === 'late' ? 'late' : 'fooled']
  const seconds = useCountdown(`${person} ${seed}`, clock === 'running' && !picked, () => { setPicked('late'); onGuess(false, true) })

  return (
    <section className="stack round">
      {!teach && <p className="who"><Face who={person} /> <span>{name} picked <b>{sideLabel}</b>. Tap the real {name}.</span></p>}
      {clock && !picked && (
        <div className={`clock-row ${seconds <= 5 ? 'is-low' : ''}`}>
          <div className="clock-bar" aria-hidden="true"><span style={{ width: `${(seconds / GUESS_SECONDS) * 100}%` }} /></div>
          <b role="timer" aria-label={`${Math.ceil(seconds)} seconds left`}>{Math.ceil(seconds)}</b>
          <span className="sr" role="status">{seconds <= 5 ? '5 seconds left' : ''}</span>
        </div>
      )}
      {order.map((kind) => (
        <button
          key={kind}
          className={`bubble ${picked ? `is-${kind}` : ''} ${picked === kind ? 'was-picked' : ''}`}
          disabled={picked !== null}
          onClick={() => { setPicked(kind); onGuess(kind === 'real') }}
        >
          {picked && <span className="tag">{kind === 'real' ? `The real ${name}` : `${name}’s fibi`}{picked === kind ? ' · your pick' : ''}</span>}
          <span className="line">{line[kind]}</span>
          {picked && kind === 'clone' && <Fibi of={person} />}
        </button>
      ))}
      <div className="verdict" role="status">
        {picked && (
          <>
            <p className="shout">{correct ? `You know ${name}.` : picked === 'late' ? 'Too slow.' : `${name}’s fibi got you.`}</p>
            <p className="quip"><Face who={person} /><span className="sr">{name} says: </span><span>{quips[quipIndex(person, seed) % quips.length]}</span></p>
          </>
        )}
      </div>
      {picked && onEmoji && <EmojiThrower person={person} onEmoji={onEmoji} />}
      {picked && (correct
        ? <div className="burst" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--turn': `${i * 26}deg`, '--far': `${90 + (i % 3) * 45}px` } as CSSProperties} />)}</div>
        : <div className="peek" aria-hidden="true"><Fibi of={person} big /></div>)}
      {picked && <button ref={nextButton} className="big" onClick={onNext}>{next}</button>}
    </section>
  )
}

function EmojiThrower({ person, onEmoji }: { person: PersonId; onEmoji: (emoji: EmoteId) => void }) {
  const [flying, setFlying] = useState<{ id: number; emoji: EmoteId; x: number }[]>([])
  const count = useRef(0)
  const toss = (emoji: EmoteId, x: number) => {
    const id = count.current++
    setFlying((f) => [...f, { id, emoji, x }])
    setTimeout(() => setFlying((f) => f.filter((one) => one.id !== id)), 1500)
    onEmoji(emoji)
  }
  return (
    <div className="thrower" role="group" aria-label={`React to ${PEOPLE[person].name}`}>
      {EMOTES.map((e, i) => <button key={e} aria-label={emoteLabel(e)} onClick={() => toss(e, 8 + i * 16.8)}><Emote id={e} who={person} /></button>)}
      {flying.map((f) => <span key={f.id} className="flying" aria-hidden="true" style={{ left: `${f.x}%`, '--drift': `${(f.id % 5) * 14 - 28}px` } as CSSProperties}><Emote id={f.emoji} who={person} /></span>)}
    </div>
  )
}
