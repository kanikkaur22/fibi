import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { SAMPLE } from '../content'
import { GuessRound, Hero } from '../ui'
import { api, supabase } from './api'
import { URL } from './config'

const MIN_AGE = 13
const TOO_YOUNG = 'fibi-too-young-2' // 2: the first one locked people without letting them check the date
const INVITE = 'fibi-invite'
const TAUGHT = 'fibi-taught'
export const isTaught = () => localStorage.getItem(TAUGHT) === 'yes'

/** Pulls the secret part out of a pasted link, or takes it as is. */
export const tokenIn = (text: string) => text.match(/join=([A-Za-z0-9]+)/)?.[1] ?? text.trim()
export const savedInvite = () => localStorage.getItem(INVITE)
export const forgetInvite = () => localStorage.removeItem(INVITE)
/** Remembers the invite, then takes it out of the address bar so it isn't shared by accident. */
export function catchInvite() {
  const token = location.hash.match(/^#join=([A-Za-z0-9]{1,60})$/)?.[1]
  if (!token) return false
  localStorage.setItem(INVITE, token)
  history.replaceState(null, '', location.pathname + location.search)
  return true
}

export function Field({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return <label className="text-field">{label}<input required value={value} onChange={(e) => onChange(e.target.value)} {...rest} /></label>
}

/** One sample friend, two answers. The round is the tutorial. */
export function Practice({ next, onDone }: { next: string; onDone: () => void }) {
  return (
    <>
      <Hero bigLogo kicker="" title={SAMPLE.prompt}><p>one’s maya, one’s her fibi. tap the real maya.</p></Hero>
      <main><GuessRound teach person={SAMPLE.person} line={SAMPLE.line} sideLabel={SAMPLE.sides[SAMPLE.line.side]} seed="sample" next={next} onGuess={() => {}} onNext={() => { localStorage.setItem(TAUGHT, 'yes'); onDone() }} /></main>
    </>
  )
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
type Step = 'practice' | 'choose' | 'new' | 'login' | 'link' | 'code' | 'group' | 'back'

/** Everything before you're in. `entering` keeps this on screen until the last step is done. */
export function Front({ entering, signedIn }: { entering: (on: boolean) => void; signedIn?: boolean }) {
  const [invite, setInvite] = useState(savedInvite())
  const [step, setStep] = useState<Step>(isTaught() ? 'choose' : 'practice')
  const [name, setName] = useState('')
  const [young, setYoung] = useState(localStorage.getItem(TOO_YOUNG) === 'yes')

  /** Makes an account if there isn't one yet (name-only unless there's a `login`), then does the last step. */
  const enter = async (as: string, last: () => Promise<unknown>, login?: { email: string; password: string }) => {
    entering(true)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) {
        const { error } = login ? await supabase.auth.signUp(login) : await supabase.auth.signInAnonymously()
        if (error) throw new Error(explain(error.code, error.message))
      }
      await api.startProfile(as)
      await last()
      entering(false)
    } catch (e) {
      return (e as Error).message
    }
  }

  const tooYoung = () => { localStorage.setItem(TOO_YOUNG, 'yes'); setYoung(true) }

  if (step === 'back') return <LoginForm title="welcome back." onBack={() => setStep(isTaught() ? 'choose' : 'practice')} />
  // Existing accounts already passed this, so they can still sign in.
  if (young) return <><Hero bigLogo kicker="" title="not yet." /><main><p>fibi is 13 and up, so u can’t join right now.</p></main>{!signedIn && <Back onClick={() => setStep('back')} />}</>
  if (invite) {
    return <Invited token={invite} onBack={() => setStep('back')} onYoung={tooYoung} onGone={() => { forgetInvite(); setInvite(null); setStep(isTaught() ? 'choose' : 'practice') }}
      onJoin={(as) => enter(as, async () => { await api.joinGroup(invite); forgetInvite() })} />
  }
  if (step === 'practice') return <><Practice next="ok i get it" onDone={() => setStep('choose')} /><Back onClick={() => setStep('back')} /></>
  if (step === 'choose') {
    return (
      <>
        <Hero bigLogo kicker="" title="now play with ur real friends." />
        <main className="stack">
          <button className="big" onClick={() => setStep('link')}>got a friend’s link?</button>
          <button className="quiet" onClick={() => setStep('code')}>got a code? start a group</button>
          <button className="quiet" onClick={() => setStep('new')}>{signedIn ? 'finish my account' : 'new here? make an account'}</button>
        </main>
        {!signedIn && <Back onClick={() => setStep('back')} />}
      </>
    )
  }
  if (step === 'link') return <PasteLink onBack={() => setStep('choose')} onToken={(t) => { localStorage.setItem(INVITE, t); setInvite(t) }} />
  if (step === 'new') {
    return (
      <>
        <Hero bigLogo kicker="" title="who are u?" />
        <main className="stack">
          <Who button="next" onYoung={tooYoung} onOk={async (as) => { if (signedIn) return enter(as, async () => {}); setName(as); setStep('login'); return undefined }} />
          <button className="plain" onClick={() => setStep('choose')}>back</button>
        </main>
      </>
    )
  }
  if (step === 'login') return <NewLogin onBack={() => setStep('new')} onMake={(login) => enter(name, async () => {}, login)} />
  if (step === 'code') {
    return (
      <>
        <Hero bigLogo kicker="" title="who’s starting this?" />
        <main><Who button="next" onYoung={tooYoung} onOk={async (as) => { setName(as); setStep('group'); return undefined }} /></main>
      </>
    )
  }
  if (step === 'group') return <><Hero bigLogo kicker="" title="name ur group." /><main><StartGroup onStart={(code, group) => enter(name, () => api.startGroup(code, group))} /></main></>
  return null
}

const Back = ({ onClick }: { onClick: () => void }) => <footer className="front-foot"><button className="plain" onClick={onClick}>already have an account? sign in</button></footer>

function Invited({ token, onJoin, onGone, onYoung, onBack }: { token: string; onBack: () => void; onJoin: (name: string) => Promise<string | undefined>; onGone: () => void; onYoung: () => void }) {
  const [group, setGroup] = useState<string>()
  const [dead, setDead] = useState('')
  useEffect(() => { api.peekInvite(token).then((g) => setGroup(g.name), (e: Error) => setDead(e.message)) }, [token])
  if (dead) return <><Hero bigLogo kicker="" title={dead} /><main><button className="big" onClick={onGone}>ok</button></main></>
  if (!group) return <Hero bigLogo kicker="" title="opening ur invite…" />
  return (
    <>
      <Hero bigLogo kicker="" title={group}><p>you’re invited.</p></Hero>
      <main><Who button="join" onYoung={onYoung} onOk={onJoin} /></main>
      <Back onClick={onBack} />
    </>
  )
}

/** A name and a birthday. The birthday is checked here and never saved or sent. */
function Who({ button, onOk, onYoung }: { button: string; onOk: (name: string) => Promise<string | undefined>; onYoung: () => void }) {
  const [name, setName] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // Without the day, counts from the end of the month, so nobody gets in early.
    if (new Date(Number(year) + MIN_AGE, Number(month) + 1, 1) > new Date()) return checking ? onYoung() : setChecking(true)
    setBusy(true)
    setError((await onOk(name.trim())) ?? '')
    setBusy(false)
  }
  return (
    <form className="stack" onSubmit={submit}>
      <Field label="what friends call u" maxLength={20} autoComplete="given-name" value={name} onChange={setName} />
      <fieldset className="born">
        <legend>when were u born? (we don’t save it)</legend>
        <select required aria-label="month" autoComplete="bday-month" value={month} onChange={(e) => { setMonth(e.target.value); setChecking(false) }}><option value="" disabled>month</option>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select>
        <select required aria-label="year" autoComplete="bday-year" value={year} onChange={(e) => { setYear(e.target.value); setChecking(false) }}><option value="" disabled>year</option>{Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y}>{y}</option>)}</select>
      </fieldset>
      {error && <p className="notice" role="alert">{error}</p>}
      {checking && <p className="notice" role="alert">u picked {MONTHS[Number(month)]} {year}. is that right?</p>}
      <button className="big" disabled={busy || !name.trim() || !month || !year}>{busy ? 'one sec…' : checking ? 'yes, that’s right' : button}</button>
    </form>
  )
}

export function PasteLink({ onToken, onBack }: { onToken: (token: string) => void; onBack?: () => void }) {
  const [text, setText] = useState('')
  return (
    <>
      <Hero bigLogo kicker="" title="paste their link." />
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); onToken(tokenIn(text)) }}>
          <Field label="link" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} onChange={setText} />
          <button className="big" disabled={!text.trim()}>open it</button>
          {onBack && <button type="button" className="plain" onClick={onBack}>back</button>}
        </form>
      </main>
    </>
  )
}

export function StartGroup({ onStart }: { onStart: (code: string, name: string) => Promise<string | undefined> }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError((await onStart(code, name)) ?? ''); setBusy(false) }}>
      <Field label="group name" maxLength={24} autoComplete="off" value={name} onChange={setName} />
      <Field label="starter code" maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={setCode} />
      {error && <p className="notice" role="alert">{error}</p>}
      <button className="big" disabled={busy || !code.trim() || !name.trim()}>{busy ? 'one sec…' : 'start it'}</button>
    </form>
  )
}

/**
 * Supabase wants an email, so a username quietly becomes one at our own project's address.
 * Nothing is ever sent there. Accounts made with a real email can still sign in with it.
 */
export const usernameOk = (name: string) => /^[a-z0-9_]{3,20}$/i.test(name.trim())
const loginFor = (name: string) => { const n = name.trim().toLowerCase(); return n.includes('@') ? n : `${n}@${new globalThis.URL(URL).hostname}` }
const NAME_RULE = 'usernames are 3 to 20 letters, numbers or _'

function PasswordField({ value, onChange, fresh }: { value: string; onChange: (v: string) => void; fresh?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="password">
      <Field label={fresh ? 'make a password (8 or more)' : 'password'} type={show ? 'text' : 'password'} autoCapitalize="none" autoComplete={fresh ? 'new-password' : 'current-password'} minLength={8} value={value} onChange={onChange} />
      <button type="button" className="plain" onClick={() => setShow(!show)}>{show ? 'hide' : 'show'}</button>
    </div>
  )
}

/** Sign in. With `fresh` it can also make an account, which only the owner's page needs. */
export function LoginForm({ title, onBack, fresh }: { title: string; onBack?: () => void; fresh?: boolean }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async (make: boolean) => {
    if (!name.includes('@') && !usernameOk(name)) return setNote(NAME_RULE)
    setNote(''); setBusy(true)
    const who = { email: loginFor(name), password }
    const { error } = make ? await supabase.auth.signUp(who) : await supabase.auth.signInWithPassword(who)
    setBusy(false)
    if (error) setNote(explain(error.code, error.message))
  }
  return (
    <>
      <Hero bigLogo kicker="" title={title} />
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void go(false) }}>
          <Field label="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={setName} />
          <PasswordField value={password} onChange={setPassword} />
          {note && <p className="notice" role="alert">{note}</p>}
          <button className="big" disabled={busy}>{busy ? 'one sec…' : 'sign in'}</button>
          {fresh && <button type="button" className="quiet" disabled={busy || !name || password.length < 8} onClick={() => void go(true)}>make a new account</button>}
          {!fresh && <p className="note">joined with just a name? that account only works on the phone u made it on.</p>}
          {onBack && <button type="button" className="plain" onClick={onBack}>back</button>}
        </form>
      </main>
    </>
  )
}

/** The last step of making an account before you have a group. */
function NewLogin({ onMake, onBack }: { onMake: (login: { email: string; password: string }) => Promise<string | undefined>; onBack: () => void }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const make = async (e: FormEvent) => {
    e.preventDefault()
    if (!usernameOk(name)) return setNote(NAME_RULE)
    setNote(''); setBusy(true)
    const problem = await onMake({ email: loginFor(name), password })
    if (problem) { setNote(problem); setBusy(false) }
  }
  return (
    <>
      <Hero bigLogo kicker="" title="make ur login." />
      <main>
        <form className="stack" onSubmit={make}>
          <Field label="pick a username" maxLength={20} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={setName} />
          <PasswordField fresh value={password} onChange={setPassword} />
          {note && <p className="notice" role="alert">{note}</p>}
          <button className="big" disabled={busy}>{busy ? 'one sec…' : 'make my account'}</button>
          <p className="note">write ur password down. we can’t reset it.</p>
          <button type="button" className="plain" onClick={onBack}>back</button>
        </form>
      </main>
    </>
  )
}

// Set while an account has a username but no password yet, so a dropped connection can't leave it half saved.
const UNFINISHED = 'fibi-unfinished'
export const isUnfinished = () => localStorage.getItem(UNFINISHED) === 'yes'

/** Turns a name-only account into one you can get back into. Without this, a new phone means starting over. */
export function KeepAccount() {
  const [open, setOpen] = useState(isUnfinished())
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!usernameOk(name)) return setNote(NAME_RULE)
    setNote(''); setBusy(true)
    const first = await supabase.auth.updateUser({ email: loginFor(name) })
    if (!first.error) localStorage.setItem(UNFINISHED, 'yes')
    const last = first.error ? first : await supabase.auth.updateUser({ password })
    if (!last.error) { localStorage.removeItem(UNFINISHED); await supabase.auth.refreshSession() }
    setBusy(false)
    if (last.error) setNote(explain(last.error.code, last.error.message))
  }
  return (
    <section className="score">
      <h2>keep ur account</h2>
      <p>right now it only lives on this phone.</p>
      {open ? (
        <form className="stack" onSubmit={save}>
          <Field label="pick a username" maxLength={20} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={setName} />
          <PasswordField fresh value={password} onChange={setPassword} />
          {note && <p className="notice" role="alert">{note}</p>}
          <button className="big" disabled={busy}>{busy ? 'saving…' : 'save it'}</button>
          <p className="note">write ur password down. we can’t reset it.</p>
        </form>
      ) : <button className="big" onClick={() => setOpen(true)}>pick a username</button>}
    </section>
  )
}

const explain = (code: string | undefined, message: string) => ({
  invalid_credentials: 'that username and password don’t match',
  user_already_exists: 'that username’s taken',
  email_exists: 'that username’s taken',
  weak_password: 'pick a stronger password',
  same_password: 'pick a different password',
  anonymous_provider_disabled: 'joining isn’t switched on yet',
  over_request_rate_limit: 'too many tries. wait a bit',
}[code ?? ''] ?? (/fetch/i.test(message) ? 'can’t reach fibi. check ur internet' : 'that didn’t work. try again'))
