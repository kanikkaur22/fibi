import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Fibi, Icon, MyFibi } from '../brand'
import { hash } from '../clone'
import { useEyesFollow } from '../eyes'
import { PLAIN } from '../fibi'
import type { Tab } from '../game'
import { useKeyboard } from '../keyboard'
import { ShareCard } from '../screens/ShareCard'
import type { Card } from '../storyCard'
import { resetTimers } from '../timer'
import { AnswerForm, Hero } from '../ui'
import Admin from './Admin'
import { api, supabase, type Board, type Group, type MyStuff, type Person } from './api'
import { Front, KeepAccount, Practice, isUnfinished, catchInvite, forgetInvite, isTaught, savedInvite } from './Front'
import { AddGroup, Waiting, type Run } from './Groups'
import { OnlineChat, forgetPhotos } from './OnlineChat'
import { OnlineMe } from './OnlineMe'
import { Round } from './Round'
import { ReportForm } from './Safety'

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'play', label: 'Play' }, { id: 'results', label: 'Results' }, { id: 'chat', label: 'Chats' }, { id: 'me', label: 'Me' },
]
const EVERY = 15_000 // ms between checks for new answers

catchInvite()

export default function OnlineApp() {
  const [session, setSession] = useState<Session | null>()
  const [entering, setEntering] = useState(false)
  const [opened, setOpened] = useState(0) // goes up when a link is opened while fibi is already open
  const [admin, setAdmin] = useState(location.hash === '#admin')
  useEffect(() => {
    const changed = () => { setAdmin(location.hash === '#admin'); if (catchInvite()) setOpened((n) => n + 1) }
    addEventListener('hashchange', changed)
    return () => removeEventListener('hashchange', changed)
  }, [])
  useKeyboard()
  useEyesFollow()
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, next) => {
      if (!next) { resetTimers(); forgetPhotos() }
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <div className="app" />
  if (admin) return <div className="app"><Admin session={session} /></div>
  if (!session || entering) return <div className="app"><Front key={opened} entering={setEntering} /></div>
  // A fresh start for each account, so nothing carries over on a shared phone.
  return <SignedIn key={session.user.id} opened={opened} temporary={!!session.user.is_anonymous || isUnfinished()} />
}

function SignedIn({ opened, temporary }: { opened: number; temporary: boolean }) {
  const [me, setMe] = useState<MyStuff>()
  const [board, setBoard] = useState<Board>()
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('today')
  const [groupId, setGroup] = useState<string>()
  const [taught, setTaught] = useState(false)
  const saves = useRef(0)

  const refresh = useCallback(async () => {
    const before = saves.current
    const stuff = await api.myStuff()
    const next = stuff.profile ? await api.board() : undefined
    if (saves.current !== before) return // a newer change is still saving
    setMe(stuff)
    setBoard(next)
  }, [])
  const run: Run = useCallback(async (work) => {
    try {
      await work()
      setError('')
      await refresh()
      return true
    } catch (e) {
      setError((e as Error).message)
      refresh().catch(() => {}) // the day may have changed, or someone left
      return false
    }
  }, [refresh])

  useEffect(() => {
    const check = () => { if (!document.hidden) refresh().then(() => setError(''), (e: Error) => setError(e.message)) }
    check()
    const timer = setInterval(check, EVERY)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [refresh])
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(''), 6000)
    return () => clearTimeout(timer)
  }, [error])

  const saveProfile = (profile: NonNullable<MyStuff['profile']>) => {
    const turn = ++saves.current
    setMe((m) => m && { ...m, profile })
    // Waits a moment so tapping through designs sends one save, not twenty.
    setTimeout(() => { if (saves.current === turn) void run(() => api.saveProfile(profile)) }, 500)
  }

  const warning = error && <p className="warning" role="alert">{error}</p>
  if (!me) return <div className="app">{warning}<Hero bigLogo kicker="" title="waking up." /></div>
  if (!me.profile || !board) return <div className="app">{warning}<Front signedIn entering={(on) => { if (!on) void refresh() }} /></div>

  const { profile } = me
  const invite = savedInvite()
  if (invite) return <div className="app">{warning}<Another key={opened} token={invite} run={run} onDone={(group) => { forgetInvite(); if (group) setGroup(group); void refresh() }} /></div>
  if (!taught && !isTaught() && !profile.fibi_asked) return <div className="app"><Practice next="ok i get it" onDone={() => setTaught(true)} /></div>
  if (!profile.fibi_asked || (profile.fibi_on && !profile.fakes_asked)) return <div className="app">{warning}<AskFakes onAnswer={(on) => void run(() => api.saveProfile({ ...profile, fibi_on: on, fakes_on: on, fakes_asked: true }))} /></div>
  const answer = me.answers.find((a) => a.day === board.day)
  const group = me.groups.find((g) => g.id === groupId) ?? me.groups[0]
  const people = new Map(me.groups.flatMap((g) => g.members).map((p) => [p.id, p]))
  const cards = makeCards(me, board, people)
  const props: Props = { me, board, answer, group, people, cards, run, go: setTab, refresh: () => void refresh().catch(() => {}), temporary, tabs: me.groups.length > 1 && <GroupPicker groups={me.groups} at={group} pick={setGroup} /> }

  return (
    <MyFibi value={profile.design}>
      <div className="app has-nav">
        {warning}
        <div className="screen" key={tab}>
          {tab === 'me' ? <OnlineMe me={me} profile={profile} cards={cards} temporary={temporary} run={run} onProfile={saveProfile} />
            : !group ? <><Hero kicker={`hi ${profile.name}`} title="first, ur people." /><main className="stack"><AddGroup run={run} /></main></>
            : !me.groups.some((g) => g.started) || (tab !== 'today' && !group.started) ? <><Hero kicker="" title={group.name} />{props.tabs}<main><Waiting group={group} /></main></>
            : tab === 'today' ? <Today {...props} group={group} />
            : tab === 'play' ? <Play key={group.id} {...props} group={group} />
            : tab === 'results' ? <Results {...props} group={group} />
            : <Chats {...props} group={group} />}
        </div>
        <nav aria-label="Main">
          {TABS.map((t) => <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}><Icon name={t.id} />{t.label}</button>)}
        </nav>
      </div>
    </MyFibi>
  )
}

type Props = {
  me: MyStuff; board: Board; answer?: MyStuff['answers'][number]; group: Group | undefined; people: Map<string, Person>; cards: Card[]
  temporary: boolean; run: Run; go: (t: Tab) => void; refresh: () => void; tabs: ReactNode
}
type InGroup = Props & { group: Group }

const GroupPicker = ({ groups, at, pick }: { groups: Group[]; at?: Group; pick: (id: string) => void }) => (
  <div className="group-tabs scrolls" role="group" aria-label="Group">{groups.map((g) => <button key={g.id} aria-pressed={g === at} onClick={() => pick(g.id)}>{g.name}</button>)}</div>
)

/** Already in, and opened a link to another group. */
function Another({ token, run, onDone }: { token: string; run: Run; onDone: (group?: string) => void }) {
  const [name, setName] = useState<string>()
  const [dead, setDead] = useState('')
  useEffect(() => { api.peekInvite(token).then((g) => setName(g.name), (e: Error) => setDead(e.message)) }, [token])
  if (dead) return <><Hero bigLogo kicker="" title={dead} /><main><button className="big" onClick={() => onDone()}>ok</button></main></>
  if (!name) return <Hero bigLogo kicker="" title="opening ur invite…" />
  return (
    <>
      <Hero bigLogo kicker="" title={name}><p>you’re invited.</p></Hero>
      <main className="stack">
        <button className="big" onClick={() => void run(async () => onDone((await api.joinGroup(token)).group))}>join</button>
        <button className="plain" onClick={() => onDone()}>not now</button>
      </main>
    </>
  )
}

/** One yes covers both: friends' fakes, and the ready-made line that stands in when nobody writes one. */
const AskFakes = ({ onAnswer }: { onAnswer: (yes: boolean) => void }) => (
  <>
    <Hero bigLogo kicker="" title="can friends pretend to be u?"><p>they write a fake u, and everyone guesses which one’s real.</p></Hero>
    <main className="stack">
      <button className="big" onClick={() => onAnswer(true)}>yes, let them try</button>
      <button className="plain" onClick={() => onAnswer(false)}>no, just let me play</button>
      <p className="note">if nobody writes one, ur fibi uses a ready-made line. u can delete any of it.</p>
    </main>
  </>
)

/** You answered, so now you get to be someone else. You never see what they really wrote until it's sent. */
function SecretJob({ person, side, prompt, onSend, onSkip }: { person: Person; side: string; prompt: string; onSend: (text: string) => Promise<unknown>; onSkip: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="score job" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSend(text.trim()); setBusy(false) }}>
      <p className="who"><Fibi design={person.design} /><span><b>secret job:</b> be {person.name}.</span></p>
      <p>{person.name} said <b>{side}</b> to “{prompt.replace(/[“”]/g, '')}” write it how they would.</p>
      <label className="text-field">ur fake {person.name}
        <textarea rows={2} maxLength={100} value={text} enterKeyHint="send" autoCapitalize="none" onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))} />
      </label>
      <button className="big" disabled={busy || !text.trim()}>{busy ? 'sending…' : 'send the fake'}</button>
      <button type="button" className="plain" onClick={onSkip}>skip</button>
    </form>
  )
}

function Today({ me, board, answer, people, temporary, run, go }: InGroup) {
  const [skipped, setSkipped] = useState<string>()
  const target = board.job && board.job.id !== skipped ? people.get(board.job.id) : undefined
  const [off, setOff] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const started = me.groups.filter((g) => g.started)
  const groups = started.filter((g) => !off.includes(g.id))
  const ready = board.friends.filter((f) => f.status === 'ready').length
  const missed = answer ? started.filter((g) => !answer.groups.includes(g.id)) : []
  return (
    <>
      <Hero kicker="today" title={me.prompt.text} />
      <main className="stack">
        {!answer ? (
          <>
            <AnswerForm
              key={me.day} sides={me.prompt.sides} button={busy ? 'posting…' : 'post it'} canPost={groups.length > 0 && !busy}
              onPost={async (side, text) => { setBusy(true); await run(() => api.postAnswer(me, side, text, groups.map((g) => g.id))); setBusy(false) }}
              extra={started.length > 1 && (
                <fieldset className="groups">
                  <legend>goes to</legend>
                  {started.map((g) => <label key={g.id}><input type="checkbox" checked={!off.includes(g.id)} onChange={() => setOff(off.includes(g.id) ? off.filter((x) => x !== g.id) : [...off, g.id])} />{g.name}</label>)}
                  {!groups.length && <p className="note">pick at least one.</p>}
                </fieldset>
              )}
            />
            <p className="note">{board.waiting ? `${board.waiting} ${board.waiting === 1 ? 'friend' : 'friends'} answered. post urs to see.` : 'nobody’s answered yet. go first.'}</p>
          </>
        ) : (
          <>
            <div className="bubble mine"><span className="tag">you · {me.prompt.sides[answer.side]}</span><span className="line">{answer.text}</span></div>
            {target && board.job && <SecretJob key={target.id} person={target} side={me.prompt.sides[board.job.side]} prompt={me.prompt.text} onSend={(text) => run(() => api.writeFake(target.id, text))} onSkip={() => setSkipped(target.id)} />}
            {ready ? <button className={target ? 'quiet' : 'big'} onClick={() => go('play')}>find the fibis: {ready} to guess</button>
              : board.friends.length ? <button className={target ? 'quiet' : 'big'} onClick={() => go('results')}>see results</button>
              : <p>ur first. check back when ur friends answer.</p>}
            {missed.map((g) => <button key={g.id} className="quiet" onClick={() => void run(() => api.shareAnswer(g.id))}>send it to {g.name} too</button>)}
            {temporary && <KeepAccount />}
          </>
        )}
        {me.groups.filter((g) => !g.started).map((g) => <div key={g.id} className="stack"><h2>{g.name}</h2><Waiting group={g} /></div>)}
      </main>
    </>
  )
}

const Locked = ({ title, text, button, onClick, tabs }: { title: string; text: string; button?: string; onClick?: () => void; tabs?: ReactNode }) => (
  <><Hero kicker="" title={title} />{tabs}<main className="stack"><p>{text}</p>{button && <button className="big" onClick={onClick}>{button}</button>}</main></>
)

function Play({ me, board, answer, group, people, tabs, run, go, refresh }: InGroup) {
  // Stays on the friend you just guessed until you press next, even if new answers arrive.
  const [showing, setShowing] = useState<string>()
  // The first real round has no clock, so nobody loses while they're still working out what this is.
  const [timed, setTimed] = useState(me.guessed_before)
  if (!answer) return <Locked title="locked." text="post urs and everyone else’s unlocks." button="answer today’s prompt" onClick={() => go('today')} />
  if (!answer.groups.includes(group.id)) return <Locked title="u skipped this one." text={`send ur answer to ${group.name} to unlock it.`} button="send it" onClick={() => void run(() => api.shareAnswer(group.id))} tabs={tabs} />
  const left = board.friends.filter((f) => f.status === 'ready' && f.groups.includes(group.id) && f.id !== showing)
  const person = people.get(showing ?? left[0]?.id ?? '')
  if (!person) return <Locked title="all caught up." text="more friends might still answer today." button="see results" onClick={() => go('results')} tabs={tabs} />
  const next = people.get(left.find((f) => f.id !== person.id)?.id ?? '')
  return (
    <>
      <Hero kicker={group.name} title={me.prompt.text} />
      {tabs}
      <main><Round key={person.id} person={person} day={board.day} sides={me.prompt.sides} timed={timed} next={next ? `next: ${next.name}` : 'see results'} onGuessed={() => { setShowing(person.id); refresh() }} onNext={() => { setTimed(true); setShowing(undefined); refresh(); if (!next) go('results') }} /></main>
    </>
  )
}

const list = (all: Person[], badge?: string) => <ul className="people">{all.map((p) => <li key={p.id}><Fibi design={p.design} />{p.name}{badge && <span className="badge">{badge}</span>}</li>)}</ul>
const isPerson = (p?: Person): p is Person => !!p

/** What you can do about a line a friend wrote as you. */
function FakeOptions({ day, by, run }: { day: number; by: { id: string; name: string } | null; run: Run }) {
  const [reporting, setReporting] = useState(false)
  if (reporting && by) return <ReportForm person={by} message={null} run={run} onDone={() => setReporting(false)} />
  return (
    <div className="row wrap">
      <button className="quiet small" onClick={() => void run(() => api.deleteFake(day))}>delete it</button>
      {by && <button className="quiet small" onClick={() => setReporting(true)}>report it</button>}
    </div>
  )
}

function Results({ me, board, answer, group, people, cards, tabs, run, go }: InGroup) {
  if (!answer) return <Locked title="no scores yet." text="answer, find the fibis, then come back." button="answer today’s prompt" onClick={() => go('today')} />
  if (!answer.groups.includes(group.id)) return <Locked title="u skipped this one." text={`send ur answer to ${group.name} to unlock it.`} button="send it" onClick={() => void run(() => api.shareAnswer(group.id))} tabs={tabs} />
  const here = board.friends.filter((f) => f.groups.includes(group.id))
  const guessed = here.filter((f) => f.status === 'guessed')
  const left = here.filter((f) => f.status === 'ready').length
  const guessedMe = board.guessed_me.filter((g) => g.groups.includes(group.id))
  const named = (ids: { id: string }[]) => ids.map((x) => people.get(x.id)).filter(isPerson)
  const fooled = named(guessedMe.filter((g) => g.fooled))
  const knew = named(guessedMe.filter((g) => !g.fooled))
  const faked = answer.fake
  const mine = faked ?? answer.fibi
  const quiet = group.members.filter((p) => !here.some((f) => f.id === p.id))
  return (
    <>
      <Hero kicker={`${group.name} · today`} title={guessed.length ? `u got ${guessed.filter((f) => f.correct).length} of ${guessed.length} right.` : 'no guesses yet.'} />
      {tabs}
      <main className="stack">
        {left > 0 && <button className="big" onClick={() => go('play')}>find the fibis: {left} to guess</button>}
        <section className="score">
          {!answer.fibi ? <><h2>ur fibi sat this one out</h2><p>{me.profile!.fibi_on ? 'it has no line today.' : 'turn it on in Me.'}</p></> : (
            <>
              <h2>{guessedMe.length ? `${faked ? 'fake u' : 'ur fibi'} fooled ${fooled.length} of ${guessedMe.length} ${guessedMe.length === 1 ? 'friend' : 'friends'}` : 'nobody’s guessed u yet'}</h2>
              <p>{fooled.length ? 'they thought this was really u.' : guessedMe.length ? 'everyone so far knew this wasn’t u.' : 'this is what they’ll see next to urs.'}</p>
              {fooled.length > 0 && list(fooled)}
              <div className="bubble is-clone"><span className="tag">{faked ? `fake u, by ${answer.fake_by?.name ?? 'a friend'}` : 'ur fibi'}</span><span className="line">{mine}</span><Fibi /></div>
              {faked && <FakeOptions day={answer.day} by={answer.fake_by} run={run} />}
            </>
          )}
        </section>
        {knew.length > 0 && <section className="score"><h2>{knew.length === 1 ? 'ur real friend' : 'ur real friends'}</h2><p>they could tell which one was u.</p>{list(knew, 'real friend')}</section>}
        {here.filter((f) => f.status !== 'ready').map((f) => {
          const p = people.get(f.id)
          return p && (
            <section key={f.id} className="score">
              <p className="who"><Fibi design={p.design} /><span>{f.status === 'open' ? <><b>{p.name}</b> has no fibi today.</> : f.status === 'wrote' ? <>u were <b>{p.name}</b> today.</> : f.correct ? <>u knew the real <b>{p.name}</b>.</> : f.late ? <>u ran out of time on <b>{p.name}</b>.</> : f.fake_by ? <><b>{f.fake_by}</b> got u pretending to be <b>{p.name}</b>.</> : <><b>{p.name}</b>’s fibi got u.</>}</span></p>
              <p className="line">{f.real}</p>
              {f.fibi && <p className="fibi-said">{f.status === 'wrote' ? 'ur fake' : f.fake_by ? `fake by ${f.fake_by}` : 'their fibi'}: {f.fibi}</p>}
            </section>
          )
        })}
        {quiet.length > 0 && <p className="note">still waiting on {quiet.map((p) => p.name).join(', ')}.</p>}
        {!left && <button className="big" onClick={() => go('chat')}>go to the chat</button>}
        <ShareCard cards={cards} today={board.day} />
      </main>
    </>
  )
}

function Chats({ me, board, answer, group, tabs, run, go }: InGroup) {
  const posted = !!answer?.groups.includes(group.id)
  const left = board.friends.some((f) => f.status === 'ready' && f.groups.includes(group.id))
  return (
    <>
      <Hero kicker={[...group.members.map((p) => p.name), 'you'].join(', ')} title={group.name} />
      {tabs}
      <main className="chat">
        <OnlineChat key={group.id} group={group} me={me.id} today={board.day} open={posted && !left} run={run} />
        {(!posted || left) && (
          <div className="stack">
            <p>{left && posted ? 'guess first so the chat doesn’t spoil it.' : answer ? 'send ur answer here to open today’s chat.' : 'today’s chat opens after u post and guess.'}</p>
            <button className="big" onClick={() => { if (answer && !posted) void run(() => api.shareAnswer(group.id)); else go(answer ? 'play' : 'today') }}>{!answer ? 'answer today’s prompt' : posted ? 'find the fibis' : 'send it'}</button>
          </div>
        )}
      </main>
    </>
  )
}

/** Story cards use only your own words, and never a friend's name. */
function makeCards(me: MyStuff, board: Board, people: Map<string, Person>): Card[] {
  const design = me.profile?.design ?? PLAIN
  const names = [...people.values()].map((p) => p.name.toLowerCase())
  const guessed = board.friends.filter((f) => f.status === 'guessed')
  return [
    ...me.answers.flatMap((a): Card[] => {
      const base = { day: a.day, design }
      const words = ` ${`${a.text} ${a.fibi}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `
      const [x, y] = a.fibi && hash(`card ${a.day} ${a.text} ${a.fibi}`) % 2 ? [a.text, a.fibi] : [a.fibi ?? '', a.text]
      return [
        { ...base, kind: 'turn', prompt: a.prompt, sides: a.sides },
        ...(a.fibi && !names.some((n) => words.includes(` ${n} `)) ? [{ ...base, kind: 'which' as const, prompt: a.prompt, a: x, b: y }] : []),
        ...(a.day === board.day && guessed.length ? [{ ...base, kind: 'score' as const, found: guessed.filter((f) => f.correct).length, of: guessed.length, ...(board.guessed_me.length && { fooled: board.guessed_me.filter((g) => g.fooled).length, friends: board.guessed_me.length }) }] : []),
      ]
    }),
    { kind: 'meet', day: board.day, design },
  ]
}
