import { useState } from 'react'
import { Fibi } from '../brand'
import type { Card } from '../storyCard'
import { Designer } from '../screens/Designer'
import { ShareCard } from '../screens/ShareCard'
import { Hero } from '../ui'
import { api, supabase, type MyStuff } from './api'
import { OwnerTools } from './Admin'
import { KeepAccount } from './Front'
import { AddGroup, GroupCard, type Run } from './Groups'
import { dayName } from './OnlineChat'

const REALEST_AFTER = 3 // guesses, so one lucky one doesn't win it

export function OnlineMe({ me, profile, cards, temporary, run, onProfile }: {
  me: MyStuff; profile: NonNullable<MyStuff['profile']>; cards: Card[]; temporary: boolean; run: Run; onProfile: (p: NonNullable<MyStuff['profile']>) => void
}) {
  const [sharing, setSharing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [erasing, setErasing] = useState(false)
  const best = me.knows_me.find((k) => k.of >= REALEST_AFTER && k.knew)
  return (
    <>
      <Hero kicker="Me" title={`${profile.name} and fibi.`} />
      <main className="stack">
        {temporary ? <KeepAccount /> : <OwnerTools />}
        <Designer design={profile.design} onChange={(design) => onProfile({ ...profile, design })} />
        {sharing ? <ShareCard cards={cards} today={me.day} start="meet" /> : <button className="quiet" onClick={() => setSharing(true)}>Share my fibi</button>}

        <section className="score">
          <div className="switch-row">
            <Fibi big shut={!profile.fibi_on} />
            <div><h2 id="fakes-label">Friends can pretend to be you</h2><p>{!profile.fibi_on ? 'Off. Nobody gets a fake you to guess.' : profile.fakes_on ? 'On. If nobody writes one, your fibi uses a ready-made line.' : 'Off. Your fibi uses a ready-made line instead.'}</p></div>
            <button role="switch" aria-checked={profile.fakes_on} aria-labelledby="fakes-label" className="switch" onClick={() => onProfile({ ...profile, fibi_on: !profile.fakes_on, fakes_on: !profile.fakes_on, fakes_asked: true })}><span /></button>
          </div>
        </section>

        {me.groups.map((g) => <GroupCard key={g.id} group={g} run={run} />)}
        {adding || !me.groups.length ? <AddGroup run={async (w) => { const ok = await run(w); if (ok) setAdding(false); return ok }} /> : <button className="quiet" onClick={() => setAdding(true)}>join or start another group</button>}

        {me.knows_me.length > 0 && (
          <section>
            <h2>Who really knows you</h2>
            <ul className="list">
              {me.knows_me.map((k) => (
                <li key={k.id}><Fibi design={k.design} /><div><p className="line">{k.name}{k === best && <span className="badge">realest friend</span>}</p><p className="note">Knew you from your fibi {k.knew} of {k.of} {k.of === 1 ? 'time' : 'times'}</p></div></li>
              ))}
            </ul>
          </section>
        )}

        {me.answers.length > 0 && (
          <section>
            <h2>What you and your fibi said</h2>
            <ul className="list">
              {me.answers.map((a) => (
                <li key={a.day}>
                  <div>
                    <p className="note">{dayName(a.day, me.day)} · {a.prompt}</p>
                    <p className="line">{a.text}</p>
                    {a.fake && <p className="fibi-said">{a.fake_by?.name ?? 'A friend'} as you: {a.fake}</p>}
                    {a.fibi && <p className="fibi-said">Your fibi: {a.fibi}</p>}
                  </div>
                  {a.fibi && <button className="quiet small" aria-label={`Delete fibi line: ${a.fibi}`} onClick={() => void run(() => api.deleteFibiLine(a.day))}>Delete fibi’s</button>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {me.blocked.length > 0 && (
          <section>
            <h2>Blocked</h2>
            <ul className="list">{me.blocked.map((b) => <li key={b.id}><p className="line">{b.name}</p><button className="quiet small" onClick={() => void run(() => api.block(b.id, false))}>Unblock</button></li>)}</ul>
          </section>
        )}

        <section className="reset">
          {/* Signing out of an account with no password would lose it, so save it first. */}
          {!temporary && <button className="quiet" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sign out</button>}
          {erasing ? (
            <>
              <p>This erases your account, answers, messages and photos for good. Copies inside safety reports are kept.</p>
              <div className="row wrap">
                <button className="big" autoFocus onClick={async () => { if (await run(() => api.deleteAccount())) await supabase.auth.signOut({ scope: 'local' }) }}>Erase my account</button>
                <button className="quiet" onClick={() => setErasing(false)}>Keep it</button>
              </div>
            </>
          ) : <button className="plain" onClick={() => setErasing(true)}>Delete my account</button>}
        </section>
      </main>
    </>
  )
}
