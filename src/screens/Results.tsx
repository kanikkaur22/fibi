import { GROUPS, PEOPLE, type GroupId, type PersonId } from '../content'
import { isPlayed, leftToGuess, myCloneResult, today, type State } from '../game'
import { Face, Fibi } from '../brand'
import { Hero } from '../ui'
import { ClipCard } from './Clip'
import { cardsFrom } from '../storyCard'
import { ShareCard } from './ShareCard'
import { AiFailed, GroupTabs, Locked } from './shared'
import { NextDay } from './Today'

type Props = {
  state: State; pickGroup: (g: GroupId) => void
  savingClip: boolean; onPostClip: () => void; onDeleteClip: () => void
  goToday: () => void; goPlay: () => void; goChat: () => void; onNextDay: () => void
}

export function Results({ state, pickGroup, savingClip, onPostClip, onDeleteClip, goToday, goPlay, goChat, onNextDay }: Props) {
  const day = today(state)
  const g = state.group
  if (!day.answer) return <Locked title="No scores yet." text="Post an answer, find the fibis, then come back." button="Answer today’s prompt" onClick={goToday} />

  if (!isPlayed(day, g)) {
    const posted = day.answer.groups.includes(g)
    return (
      <>
        <Hero kicker={GROUPS[g].name} title={posted ? 'Not done yet.' : 'You skipped this one.'} />
        <GroupTabs state={state} pick={pickGroup} />
        <main className="stack">
          <p>{posted ? `${leftToGuess(day, g).length} left to guess in ${GROUPS[g].name}.` : `You didn’t post to ${GROUPS[g].name} today.`}</p>
          {posted && <button className="big" onClick={goPlay}>Find the fibis</button>}
        </main>
      </>
    )
  }

  const members = GROUPS[g].members
  const fooledMe = members.filter((p) => !day.guesses[p])
  const mine = myCloneResult(state, [g])
  const knewMe = mine?.friends.filter((p) => !mine.fooled.includes(p)) ?? []
  const nextGroup = day.answer.groups.find((other) => !isPlayed(day, other))

  return (
    <>
      <Hero kicker={`${GROUPS[g].name} · day ${state.day}`} title={`You got ${members.length - fooledMe.length} of ${members.length} right.`} />
      <GroupTabs state={state} pick={pickGroup} />
      <main className="stack">
        {day.aiFailed && <AiFailed reason={day.aiFailed} />}
        {savingClip && <p role="status">Saving your clip…</p>}
        {day.clip?.group === g && <ClipCard key={day.clip.id} id={day.clip.id} day={state.day} group={GROUPS[g].name} onPost={onPostClip} onDelete={onDeleteClip} />}
        <section className="score">
          <h2>{fooledMe.length ? 'These fibis fooled you' : 'No fibi fooled you'}</h2>
          <p>{fooledMe.some((p) => day.late?.includes(p)) ? 'You tapped their fibi, or ran out of time.' : fooledMe.length ? 'You tapped their fibi instead of them.' : 'You tapped the real person every time.'}</p>
          {fooledMe.length > 0 && <People list={fooledMe} />}
        </section>
        <section className="score">
          {mine ? (
            <>
              <h2>Your fibi fooled {mine.fooled.length} of {mine.friends.length} friends</h2>
              <p>{mine.fooled.length ? 'They thought this line was really you.' : 'Everyone knew this line wasn’t you.'}</p>
              {mine.fooled.length > 0 && <People list={mine.fooled} />}
              <div className="bubble is-clone"><span className="tag">Your fibi</span><span className="line">{day.myClone[g]!.text}</span><Fibi /></div>
            </>
          ) : (
            <><h2>Your fibi sat this one out</h2><p>{state.cloneOn ? 'It has no line here today.' : 'It’s switched off. You can turn it on in Me.'}</p></>
          )}
        </section>
        {mine && (
          <section className="score">
            <h2>{knewMe.length ? knewMe.length === 1 ? 'Your real friend' : 'Your real friends' : 'No real friends today'}</h2>
            <p>{knewMe.length ? 'They could tell you from your fibi.' : 'Your fibi fooled everyone. Awkward for them.'}</p>
            {knewMe.length > 0 && <People list={knewMe} badge="real friend" />}
          </section>
        )}
        {nextGroup
          ? <button className="big" onClick={() => { pickGroup(nextGroup); goPlay() }}>Now {GROUPS[nextGroup].name}: {leftToGuess(day, nextGroup).length} to go</button>
          : <button className="big" onClick={goChat}>React in the chat</button>}
        <ShareCard cards={cardsFrom(state)} today={state.day} />
        {!nextGroup && <NextDay state={state} onNextDay={onNextDay} />}
      </main>
    </>
  )
}

function People({ list, badge }: { list: PersonId[]; badge?: string }) {
  return <ul className="people">{list.map((p) => <li key={p}><Face who={p} />{PEOPLE[p].name}{badge && <span className="badge">{badge}</span>}</li>)}</ul>
}
