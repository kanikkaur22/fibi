import { useState } from 'react'
import { GROUPS, GROUP_IDS, PROMPTS, STARTERS, type GroupId } from '../content'
import { promptIndex, whoKnowsYou, type State } from '../game'
import { Face, Fibi } from '../brand'
import { PEOPLE, type PersonId } from '../content'
import { PLAIN, type Design } from '../fibi'
import { Hero } from '../ui'
import { Designer } from './Designer'
import { cardsFrom } from '../storyCard'
import { ShareCard } from './ShareCard'

const REALEST_AFTER = 3 // days, so one lucky guess doesn't win it

export function Me({ state, live, onToggle, onDesign, onDelete, onReset }: {
  state: State; live: boolean; onToggle: () => void; onDesign: (d: Design) => void; onDelete: (day: number, g: GroupId) => void; onReset: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [sharing, setSharing] = useState(false)
  const days = Object.entries(state.days).map(([n, d]) => ({ n: Number(n), ...d })).reverse()
  const cloneLines = days.flatMap((d) => GROUP_IDS.flatMap((g) => (d.myClone[g] ? [{ day: d.n, g, ...d.myClone[g] }] : [])))
  const { days: daysPlayed, friends: knowers } = whoKnowsYou(state)
  const best = knowers[0]?.knew ? knowers[0].knew / knowers[0].of : 0
  const answers = [
    ...days.flatMap((d) => {
      if (!d.answer) return []
      const p = PROMPTS[promptIndex(d.n)]
      return [{ key: `d${d.n}`, prompt: p.text, side: p.sides[d.answer.side], text: d.answer.text, where: `Day ${d.n} · ${d.answer.groups.map((g) => GROUPS[g].name).join(', ')}` }]
    }),
    ...state.starters.map((a, i) => ({ key: `s${i}`, prompt: STARTERS[i].text, side: STARTERS[i].sides[a.side], text: a.text, where: 'Warm-up' })),
  ]

  return (
    <>
      <Hero kicker="Me" title="You and your fibi." />
      <main className="stack">
        <Designer design={state.design ?? PLAIN} onChange={onDesign} />
        {sharing ? <ShareCard cards={cardsFrom(state)} today={state.day} start="meet" /> : <button className="quiet" onClick={() => setSharing(true)}>Share my fibi</button>}

        <section className="score">
          <div className="switch-row">
            <Fibi big shut={!state.cloneOn} />
            <div>
              <h2 id="clone-label">{live ? 'Live fibi' : 'fibi (demo mode)'}</h2>
              <p>{!state.cloneOn ? 'Off. It writes nothing and nobody sees it.' : live ? 'On. AI writes a new line in your style.' : 'On. No AI yet: it restyles ready-made lines to look like yours.'}</p>
            </div>
            <button role="switch" aria-checked={state.cloneOn} aria-labelledby="clone-label" className="switch" onClick={onToggle}><span /></button>
          </div>
        </section>

        {knowers.length > 0 && (
          <section>
            <h2>Who really knows you</h2>
            <ul className="list">
              {knowers.map((k) => (
                <li key={k.person}>
                  <Face who={k.person} />
                  <div>
                    <p className="line">{PEOPLE[k.person].name}{daysPlayed >= REALEST_AFTER && best > 0 && k.knew / k.of === best && <span className="badge">realest friend</span>}</p>
                    <p className="note">Knew you from your fibi {k.knew} of {k.of} {k.of === 1 ? 'time' : 'times'}</p>
                  </div>
                </li>
              ))}
            </ul>
            {daysPlayed < REALEST_AFTER && <p className="note">Play {REALEST_AFTER} days to find out who’s your realest friend.</p>}
          </section>
        )}

        <section>
          <h2>Your friends’ fibis</h2>
          <ul className="fibis">
            {(Object.keys(PEOPLE) as PersonId[]).map((p) => <li key={p}><Fibi of={p} big />{PEOPLE[p].name}’s</li>)}
          </ul>
        </section>

        <section>
          <h2>Things your fibi said</h2>
          {cloneLines.length === 0 && <p className="note">Nothing yet. It writes when you post.</p>}
          <ul className="list">
            {cloneLines.map((l) => (
              <li key={`${l.day}${l.g}`}>
                <div>
                  <p className="line">{l.text}</p>
                  <p className="note">Day {l.day} · {GROUPS[l.g].name} · {l.source === 'live' ? 'written by AI' : 'demo mode'}</p>
                </div>
                <button className="quiet small" aria-label={`Delete fibi line: ${l.text}`} onClick={() => onDelete(l.day, l.g)}>Delete</button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Things you actually said</h2>
          <ul className="list">
            {answers.map((a) => (
              <li key={a.key}><div><p className="note">{a.prompt} <b>{a.side}</b></p><p className="line">{a.text}</p><p className="note">{a.where}</p></div></li>
            ))}
          </ul>
        </section>

        <section className="reset">
          {confirming ? (
            <>
              <p>This erases every answer, guess, message, photo and clip in this browser.</p>
              <div className="row"><button className="big" autoFocus onClick={onReset}>Erase it all</button><button className="quiet" onClick={() => setConfirming(false)}>Keep it</button></div>
            </>
          ) : <button className="quiet" onClick={() => setConfirming(true)}>Reset demo</button>}
        </section>
      </main>
    </>
  )
}
