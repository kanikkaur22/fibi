import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Fibi } from '../brand'
import { GUESS_SECONDS, useCountdown } from '../timer'
import { api, type Person } from './api'

type Opened = Awaited<ReturnType<typeof api.openRound>>
type Result = Awaited<ReturnType<typeof api.guess>>

/** One real friend, two lines. The database decides if you're right, so there's nothing to peek at here. */
export function Round({ person, day, sides, timed, next, onGuessed, onNext }: { person: Person; day: number; sides: [string, string]; timed: boolean; next: string; onGuessed: () => void; onNext: () => void }) {
  const [round, setRound] = useState<Opened>()
  const [picked, setPicked] = useState<number | null>()
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const nextButton = useRef<HTMLButtonElement>(null)
  const open = () => { setError(''); api.openRound(person.id).then(setRound, (e: Error) => setError(e.message)) }
  useEffect(open, [person.id])
  useEffect(() => {
    if (!result) return
    nextButton.current?.focus({ preventScroll: true })
    nextButton.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [result])

  const pick = (choice: number | null) => {
    setPicked(choice)
    setError('')
    api.guess(person.id, choice).then((r) => { setResult(r); onGuessed() }, (e: Error) => setError(e.message))
  }
  const waiting = picked !== undefined
  const seconds = useCountdown(`${person.id} ${day}`, timed && !!round && !waiting, () => pick(null))

  if (!round) return error ? <div className="stack"><p className="notice" role="alert">{error}</p><button className="big" onClick={open}>try again</button><button className="quiet" onClick={onNext}>skip</button></div> : <p role="status">getting {person.name}’s answers…</p>

  return (
    <section className="stack round">
      <p className="who"><Fibi design={person.design} /> <span>{person.name} said <b>{sides[round.side]}</b>. tap the real {person.name}.</span></p>
      {timed && !waiting && (
        <div className={`clock-row ${seconds <= 5 ? 'is-low' : ''}`}>
          <div className="clock-bar" aria-hidden="true"><span style={{ width: `${(seconds / GUESS_SECONDS) * 100}%` }} /></div>
          <b role="timer" aria-label={`${Math.ceil(seconds)} seconds left`}>{Math.ceil(seconds)}</b>
          <span className="sr" role="status">{seconds <= 5 ? '5 seconds left' : ''}</span>
        </div>
      )}
      {round.lines.map((line, i) => {
        const real = result?.real === i
        return (
          <button key={i} className={`bubble ${result ? (real ? 'is-real' : 'is-clone') : ''} ${picked === i ? 'was-picked' : ''}`} disabled={waiting} onClick={() => pick(i)}>
            {result && <span className="tag">{real ? `the real ${person.name}` : result.fake_by ? `fake, by ${result.fake_by}` : `${person.name}’s fibi`}{picked === i ? ' · ur pick' : ''}</span>}
            <span className="line">{line}</span>
            {result && !real && <Fibi design={person.design} />}
          </button>
        )
      })}
      {error && <><p className="notice" role="alert">{error}</p><button className="big" onClick={() => pick(picked ?? null)}>try again</button></>}
      <div className="verdict" role="status">{result && <p className="shout">{result.correct ? `u know ${person.name}.` : result.late ? 'too slow.' : result.fake_by ? `${result.fake_by} got u.` : `${person.name}’s fibi got u.`}</p>}</div>
      {result && (result.correct
        ? <div className="burst" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--turn': `${i * 26}deg`, '--far': `${90 + (i % 3) * 45}px` } as CSSProperties} />)}</div>
        : <div className="peek" aria-hidden="true"><Fibi design={person.design} big /></div>)}
      {result && <button ref={nextButton} className="big" onClick={onNext}>{next}</button>}
    </section>
  )
}
