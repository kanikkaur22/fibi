import { useEffect, useState } from 'react'
import { GROUPS, PEOPLE, PROMPTS, type GroupId, type PersonId } from '../content'
import type { EmoteId } from '../emotes'
import { isPlayed, leftToGuess, promptIndex, today, type State } from '../game'
import type { Recorder } from '../recorder'
import { GuessRound, Hero, answerOrder } from '../ui'
import { RecordStrip } from './Clip'
import { GroupTabs, Locked } from './shared'

export function Play({ state, rec, pickGroup, onGuess, onEmoji, onDone, goToday }: {
  state: State; rec: Recorder; pickGroup: (g: GroupId) => void; onEmoji: (p: PersonId, emoji: EmoteId) => void
  onGuess: (p: PersonId, correct: boolean, late?: boolean) => void
  onDone: () => void; goToday: () => void
}) {
  // The friend on screen stays put after the tap, until "next" is pressed.
  const [showing, setShowing] = useState<PersonId | null>(null)
  const day = today(state)
  const prompt = PROMPTS[promptIndex(state.day)]
  const g = state.group

  // The camera is only ever on while you're on this screen, playing this group.
  const { stop, scene } = rec
  useEffect(() => stop, [stop, g])

  if (!day.answer) return <Locked title="Nothing to see yet." text="Post your answer and everyone else’s unlock." button="Answer today’s prompt" onClick={goToday} />
  if (!day.answer.groups.includes(g)) {
    return (
      <>
        <Hero kicker={GROUPS[g].name} title="You skipped this one." />
        <GroupTabs state={state} pick={pickGroup} />
        <main><p>You didn’t post to {GROUPS[g].name} today, so their answers stay locked.</p></main>
      </>
    )
  }

  const left = leftToGuess(day, g)
  const person = showing ?? left[0]
  if (!person) {
    return (
      <>
        <Hero kicker={GROUPS[g].name} title="All guessed." />
        <GroupTabs state={state} pick={pickGroup} />
        <main><button className="big" onClick={onDone}>See results</button></main>
      </>
    )
  }

  const members = GROUPS[g].members
  const guessedElsewhere = members.filter((p) => day.guesses[p] !== undefined && p !== person)
  const cameFromOtherGroup = day.answer.groups.filter((other) => other !== g && isPlayed(day, other))
    .flatMap((other) => GROUPS[other].members.filter((p) => guessedElsewhere.includes(p)))
  const line = prompt.friends[person]
  const { name } = PEOPLE[person]
  scene.current = {
    prompt: prompt.text,
    caption: !showing ? `Which one is really ${name}?` : day.late?.includes(person) ? 'Too slow.' : day.guesses[person] ? `You know ${name}.` : `${name}’s fibi got you.`,
    answers: answerOrder(person, `day ${state.day}`).map((kind) => ({
      text: line[kind], real: kind === 'real', tag: kind === 'real' ? `The real ${name}` : `${name}’s fibi`,
    })),
    revealed: !!showing,
  }
  const remaining = left.filter((p) => p !== person)

  return (
    <>
      <Hero kicker={`${GROUPS[g].name} · ${members.length - left.length + (showing ? 0 : 1)} of ${members.length}`} title={prompt.text} />
      <GroupTabs state={state} pick={(next) => { setShowing(null); pickGroup(next) }} />
      <main>
        <RecordStrip rec={rec} onStart={() => void rec.start(g, state.day)} />
        <GuessRound
          key={`${state.day} ${person}`} person={person} line={line} sideLabel={prompt.sides[line.side]} seed={`day ${state.day}`}
          next={remaining.length ? `Next: ${PEOPLE[remaining[0]].name}` : 'See results'}
          clock={rec.status === 'starting' ? 'paused' : 'running'}
          onGuess={(correct, late) => { setShowing(person); onGuess(person, correct, late) }}
          onEmoji={(emoji) => { rec.throwEmoji(emoji, person); onEmoji(person, emoji) }}
          onNext={() => { setShowing(null); if (!remaining.length) onDone() }}
        />
        {cameFromOtherGroup.length > 0 && (
          <p className="note">You already guessed {cameFromOtherGroup.map((p) => PEOPLE[p].name).join(' and ')}. No repeats: it counts here too.</p>
        )}
      </main>
    </>
  )
}
