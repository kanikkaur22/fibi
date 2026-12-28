import { useState } from 'react'
import { GROUPS, PROMPTS, type GroupId, type Side } from '../content'
import { friendsIn, isPlayed, openGroups, promptIndex, today, type State } from '../game'
import { Face, Icon } from '../brand'
import { AnswerForm, Hero } from '../ui'
import { AiFailed } from './shared'

export function Today({ state, onPost, onPlay, onRecord, onNextDay }: {
  state: State; onPost: (side: Side, text: string, groups: GroupId[]) => void; onPlay: () => void; onRecord: () => void; onNextDay: () => void
}) {
  const [off, setOff] = useState<GroupId[]>([])
  const day = today(state)
  const prompt = PROMPTS[promptIndex(state.day)]
  const groups = openGroups.filter((g) => !off.includes(g))
  const friends = friendsIn(day.answer?.groups ?? groups)
  const allPlayed = day.answer?.groups.every((g) => isPlayed(day, g))

  return (
    <>
      <Hero kicker={`Day ${state.day}`} title={prompt.text} />
      <main>
        {!day.answer ? (
          <AnswerForm
            sides={prompt.sides} button="Post it" canPost={groups.length > 0}
            onPost={(side, text) => onPost(side, text, groups)}
            extra={
              <fieldset className="groups">
                <legend>Goes to</legend>
                {openGroups.map((g) => (
                  <label key={g}>
                    <input type="checkbox" checked={!off.includes(g)} onChange={() => setOff(off.includes(g) ? off.filter((x) => x !== g) : [...off, g])} />
                    {GROUPS[g].name}
                  </label>
                ))}
                {!groups.length && <p className="note">Pick at least one group.</p>}
              </fieldset>
            }
          />
        ) : (
          <div className="stack">
            <div className="bubble mine"><span className="tag">You · {prompt.sides[day.answer.side]}</span><span className="line">{day.answer.text}</span></div>
            <p className="note">Posted to {day.answer.groups.map((g) => GROUPS[g].name).join(' and ')}.</p>
            {day.aiFailed && <AiFailed reason={day.aiFailed} />}
            <button className="big" onClick={onPlay}>{allPlayed ? 'See results' : 'Find the fibis'}</button>
            {!allPlayed && <button className="quiet record-start" onClick={onRecord}><Icon name="video" />Record while I play</button>}
          </div>
        )}
        {!day.answer && friends.length > 0 && (
          <div className="locked">
            <span className="faces">{friends.map((p) => <Face key={p} who={p} shut />)}</span>
            <p>{friends.length} friends answered. Post yours to see.</p>
          </div>
        )}
        <NextDay state={state} onNextDay={onNextDay} />
      </main>
    </>
  )
}

export function NextDay({ state, onNextDay, loud }: { state: State; onNextDay: () => void; loud?: boolean }) {
  const loops = state.day % PROMPTS.length === 0
  return (
    <div className="next-day">
      <button className={loud ? 'big' : 'quiet'} onClick={onNextDay}>Next day →</button>
      {loops && <p className="note">That’s all {PROMPTS.length} prompts. Next day starts them over.</p>}
    </div>
  )
}
