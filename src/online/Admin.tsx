// Your private page, at fibi's address with #admin on the end. The database checks who's asking, every time.
import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { Hero } from '../ui'
import { admin, type AdminHome, type AdminPrompt } from './api'
import { LoginForm, Field, KeepAccount } from './Front'
import { spaced, type Run } from './Groups'

export default function Admin({ session }: { session: Session | null }) {
  const [home, setHome] = useState<AdminHome>()
  const [error, setError] = useState('')
  const load = useCallback(() => admin.home().then((h) => { setHome(h); setError('') }, (e: Error) => setError(e.message)), [])
  const ready = session && !session.user.is_anonymous
  useEffect(() => { if (ready) void load() }, [ready, load])
  const run: Run = async (work) => {
    try { await work(); await load(); return true } catch (e) { setError((e as Error).message); return false }
  }

  if (!session) return <LoginForm title="ur private page." fresh />
  if (!ready) return <><Hero kicker="private" title="pick a username first." /><main><KeepAccount /></main></>
  if (!home) {
    return (
      <>
        <Hero kicker="private" title={error || 'loading…'} />
        {error && (
          <main className="stack">
            <p>If you run fibi, paste this into Supabase’s SQL Editor, press Run, then try again.</p>
            <pre className="link-text">insert into fibi.admins values ('{session.user.id}') on conflict do nothing;</pre>
            <button className="big" onClick={() => void load()}>try again</button>
          </main>
        )}
      </>
    )
  }
  return <><Hero kicker="private" title="running fibi." /><main className="stack"><Tools home={home} error={error} run={run} /></main></>
}

const Tools = ({ home, error, run }: { home: AdminHome; error: string; run: Run }) => (
  <>
    {error && <p className="notice" role="alert">{error}</p>}
    {home.reports > 0 && <p className="notice">{home.reports} {home.reports === 1 ? 'report' : 'reports'} so far. Read them in Supabase: Table Editor, schema “fibi”, table “reports”.</p>}
    <Codes home={home} run={run} />
    <Stats f={home.funnel} />
    <Prompts home={home} run={run} />
  </>
)

/** The same tools inside Me. The database only answers the owner, so everyone else sees nothing here. */
export function OwnerTools() {
  const [home, setHome] = useState<AdminHome>()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { admin.home().then(setHome, () => {}) }, [])
  if (!home) return null
  const run: Run = async (work) => {
    try { await work(); setHome(await admin.home()); setError(''); return true } catch (e) { setError((e as Error).message); return false }
  }
  return (
    <>
      <button className="owner-row" aria-expanded={open} onClick={() => setOpen(!open)}><span><b>Run fibi</b><span className="note">Codes, prompts and stats. Only you see this.</span></span><span aria-hidden="true">{open ? '–' : '+'}</span></button>
      {open && <Tools home={home} error={error} run={run} />}
    </>
  )
}

function Codes({ home, run }: { home: AdminHome; run: Run }) {
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  return (
    <section className="score">
      <h2>Starter codes</h2>
      <p className="note">Each one starts one group, once.</p>
      <Field label="Who’s it for? (only you see this)" required={false} maxLength={40} autoComplete="off" value={note} onChange={setNote} />
      <button className="big" onClick={async () => { if (await run(() => admin.newCode(note))) setNote('') }}>Make a code</button>
      <ul className="admin-list">
        {home.codes.map((c) => (
          <li key={c.code}>
            <div><b className={`code ${c.used || c.off ? 'is-spent' : ''}`}>{spaced(c.code)}</b><p className="note">{[c.used ? 'used' : c.off ? 'off' : 'ready', c.note, c.passed_on && 'from a group'].filter(Boolean).join(' · ')}</p></div>
            {!c.used && (
              <div className="row">
                {!c.off && <button className="quiet small" onClick={() => navigator.clipboard.writeText(spaced(c.code)).then(() => setCopied(c.code), () => {})}>{copied === c.code ? 'Copied' : 'Copy'}</button>}
                <button className="quiet small" onClick={() => void run(() => admin.codeOff(c.code, !c.off))}>{c.off ? 'Turn on' : 'Turn off'}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="switch-row">
        <div><h3 id="pass-label">Give each group 1 code to pass on</h3><p className="note">{home.groups_get_code ? 'On.' : 'Off. Only you can make codes.'}</p></div>
        <button role="switch" aria-checked={home.groups_get_code} aria-labelledby="pass-label" className="switch" onClick={() => void run(() => admin.groupsGetCode(!home.groups_get_code))}><span /></button>
      </div>
    </section>
  )
}

const ENOUGH = 10 // fewer than this and a percent means nothing
function Stats({ f }: { f: AdminHome['funnel'] }) {
  const steps = [
    { label: 'Joined after opening an invite', n: f.joined, of: f.link_opens, lost: 'opened an invite and didn’t join' },
    { label: 'Answered after opening fibi', n: f.answered, of: f.opened, lost: 'opened fibi and didn’t answer' },
    { label: 'Finished guessing after answering', n: f.finished, of: f.answered, lost: 'answered and didn’t finish guessing' },
    { label: 'Sent a chat after finishing', n: f.chatted, of: f.finished, lost: 'finished guessing and didn’t chat' },
    { label: 'Came back the next day', n: f.returned, of: f.could_return, lost: 'played one day and didn’t come back the next' },
  ].map((s) => ({ ...s, share: s.of ? Math.min(1, s.n / s.of) : 0 }))
  const worst = steps.filter((s) => s.of >= ENOUGH).sort((a, b) => a.share - b.share)[0]
  return (
    <section className="score">
      <h2>Where people quit</h2>
      <p>{worst ? <><b>Biggest drop:</b> about {Math.round((1 - worst.share) * 10)} in 10 {worst.lost}.</> : 'Not enough people yet to say.'}</p>
      <ul className="funnel">
        {steps.map((s) => (
          <li key={s.label}><p><span>{s.label}</span><b>{s.of ? `${s.n} of ${s.of}` : "none yet"}</b></p><div className="clock-bar" aria-hidden="true"><span style={{ width: `${s.share * 100}%` }} /></div></li>
        ))}
      </ul>
      <p className="note">Last 14 days. One person on one day counts once. Opening an invite twice counts twice.</p>
    </section>
  )
}

/** Keep: close to even, and people talked about it. Cut: nearly everyone agreed. */
function verdict(p: AdminPrompt) {
  const people = p.a + p.b
  if (people < 5) return null
  const most = Math.max(p.a, p.b) / people
  return most >= 0.85 ? 'cut' : most <= 0.6 && p.messages >= people ? 'keep' : null
}

const EMPTY = { id: null, text: '', sides: ['', ''], lines: [[], []], live: false } as const
type Draft = Pick<AdminPrompt, 'text' | 'sides' | 'lines' | 'live'> & { id: number | null }

function Prompts({ home, run }: { home: AdminHome; run: Run }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [show, setShow] = useState<'live' | 'drafts'>('live')
  const live = home.prompts.filter((p) => p.live)
  const drafts = home.prompts.filter((p) => !p.live)
  const list = show === 'live' ? live : drafts
  const fresh = live.filter((p) => p.last_day === null).length
  const move = (p: AdminPrompt, to: number) => {
    const rest = list.filter((x) => x !== p)
    rest.splice(to, 0, p)
    const other = show === 'live' ? drafts : live
    void run(() => admin.order((show === 'live' ? [...rest, ...other] : [...other, ...rest]).map((x) => x.id)))
  }
  const save = async (d: Draft) => { if (await run(() => admin.savePrompt(d))) setEditing(null) }
  return (
    <section className="score">
      <h2>Prompts</h2>
      <p>{fresh ? `${fresh} new ${fresh === 1 ? 'day' : 'days'} left before any repeat.` : 'No new ones left, so the oldest are repeating.'}</p>
      <div className="kinds" role="group" aria-label="Which prompts">
        <button className="quiet small" aria-pressed={show === 'live'} onClick={() => setShow('live')}>Live ({live.length})</button>
        <button className="quiet small" aria-pressed={show === 'drafts'} onClick={() => setShow('drafts')}>Drafts ({drafts.length})</button>
      </div>
      <p className="note">{show === 'live' ? 'They go out in this order, one a day.' : 'Nobody sees these until you publish them.'}</p>
      {editing === 'new' ? <PromptForm start={EMPTY as unknown as Draft} onSave={save} onCancel={() => setEditing(null)} /> : <button className="quiet" onClick={() => setEditing('new')}>Add a prompt</button>}
      <ol className="admin-list">
        {list.map((p, i) => {
          const people = p.a + p.b
          const mark = verdict(p)
          if (editing === p.id) return <li key={p.id}><PromptForm start={p} onSave={save} onCancel={() => setEditing(null)} /></li>
          return (
            <li key={p.id}>
              <div>
                <p className="line">{p.text}{mark && <span className={`badge ${mark === 'cut' ? 'is-cut' : ''}`}>{mark}</span>}</p>
                <p className="note">{people ? `${p.sides[0]} ${Math.round((p.a / people) * 100)}% · ${p.sides[1]} ${Math.round((p.b / people) * 100)}% · ${people} answered · ${p.messages} chats` : `${p.sides.join(' / ')} · ${p.last_day === null ? 'not used yet' : 'nobody answered'}`}{p.by_ai && ' · AI wrote it'}</p>
              </div>
              <div className="row wrap">
                {!p.live && <button className="quiet small" onClick={() => void run(() => admin.savePrompt({ ...p, live: true }))}>Publish</button>}
                <button className="quiet small" onClick={() => setEditing(p.id)}>Edit</button>
                <button className="quiet small" aria-label={`Move up: ${p.text}`} disabled={i === 0} onClick={() => move(p, i - 1)}>↑</button>
                <button className="quiet small" aria-label={`Move down: ${p.text}`} disabled={i === list.length - 1} onClick={() => move(p, i + 1)}>↓</button>
                <button className="quiet small" disabled={i === 0} onClick={() => move(p, 0)}>To top</button>
                {deleting === p.id
                  ? <button className="quiet small is-cut" onClick={() => void run(() => admin.deletePrompt(p.id))}>Really delete</button>
                  : <button className="quiet small" onClick={() => setDeleting(p.id)}>Delete</button>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function PromptForm({ start, onSave, onCancel }: { start: Draft; onSave: (d: Draft) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(start.text)
  const [sides, setSides] = useState<[string, string]>([...start.sides])
  const [lines, setLines] = useState(start.lines.map((l) => l.join('\n')))
  const [live, setLive] = useState(start.live)
  const split = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean)
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void onSave({ id: start.id, text, sides, lines: [split(lines[0]), split(lines[1])], live }) }}>
      <Field label="Prompt" maxLength={90} value={text} onChange={setText} />
      {([0, 1] as const).map((i) => (
        <div key={i} className="stack">
          <Field label={`Side ${i + 1}`} maxLength={20} value={sides[i]} onChange={(v) => setSides(i ? [sides[0], v] : [v, sides[1]])} />
          <label className="text-field">Lines a fibi could say for side {i + 1}, one per row
            <textarea rows={4} value={lines[i]} placeholder="4 or more is best. Blank works too." onChange={(e) => setLines(i ? [lines[0], e.target.value] : [e.target.value, lines[1]])} />
          </label>
        </div>
      ))}
      <label className="check"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />Live</label>
      <div className="row"><button className="big">Save</button><button type="button" className="quiet" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}
