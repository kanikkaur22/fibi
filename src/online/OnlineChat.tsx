import { useCallback, useEffect, useRef, useState } from 'react'
import { Fibi, Icon } from '../brand'
import { EMOTES, Emote, emoteLabel, type EmoteId } from '../emotes'
import { COLORS } from '../fibi'
import { Composer } from '../screens/Chat'
import { api, type ChatMessage, type Group, type NightLine } from './api'
import type { Run } from './Groups'
import { ReportForm } from './Safety'

const QUICK = ['i would never say that', 'how did u fall for that', 'ok that was accurate']
const EVERY = 4000 // ms between checks for new messages

export function OnlineChat({ group, me, today, open, run }: { group: Group; me: string; today: number; open: boolean; run: Run }) {
  const [messages, setMessages] = useState<ChatMessage[]>()
  const [opener, setOpener] = useState<string | null>(null)
  const [night, setNight] = useState<NightLine[]>([])
  const [replyTo, setReplyTo] = useState<ChatMessage>()
  const end = useRef<HTMLDivElement>(null)
  const refresh = useCallback(() => api.chat(group.id).then((c) => { setMessages(c.messages); setOpener(c.opener) }, () => {}), [group.id])
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => { if (!document.hidden) void refresh() }, EVERY)
    return () => clearInterval(timer)
  }, [refresh, open])
  const loadNight = useCallback(() => api.night(group.id).then(setNight, () => {}), [group.id])
  useEffect(() => { void loadNight() }, [loadNight, today])
  const last = messages?.at(-1)?.id
  useEffect(() => { if (last) end.current?.scrollIntoView({ block: 'end' }) }, [last])
  const act = async (work: () => Promise<unknown>) => { const ok = await run(work); await refresh(); return ok }

  if (!messages) return <p role="status">loading the chat…</p>
  const shown = messages.filter((m) => m.day < today || open)
  const days = [...new Set(shown.map((m) => m.day))]
  const older = days.filter((d) => d < today)
  const who = (m: ChatMessage) => (m.from === me ? 'you' : m.name)
  const preview = (m?: ChatMessage) => (!m ? 'deleted message' : `${who(m)}: ${m.text || (m.sticker ? emoteLabel(m.sticker) : 'photo')}`)

  const bubbles = (d: number) => (
          <ol className="messages">
            {shown.filter((m) => m.day === d).map((m) => (
              <Bubble key={m.id} m={m} me={me} name={who(m)} canDelete={m.from === me || group.mine} run={act}
                quoted={m.reply_to ? preview(messages.find((x) => x.id === m.reply_to)) : undefined} onReply={open ? () => setReplyTo(m) : undefined} />
            ))}
          </ol>
  )

  return (
    <>
      {older.map((d) => <section key={d} aria-label={dayName(d, today)}><h2 className="day-line">{dayName(d, today)}</h2>{bubbles(d)}</section>)}
      {night.length > 1 && <Night lines={night} onDelete={(id) => void run(() => api.deleteNightLine(id)).then(loadNight)} />}
      {open && (
        <section aria-label="today">
          <h2 className="day-line">today</h2>
          {opener && <p className="opener">{opener}</p>}
          {bubbles(today)}
        </section>
      )}
      {open && !shown.some((m) => m.day === today && m.from === me) && (
        <div className="quick" role="group" aria-label="Quick replies">{QUICK.map((q) => <button key={q} className="quiet small" onClick={() => void act(() => api.send(group.id, { text: q }))}>{q}</button>)}</div>
      )}
      {open && <Composer key={group.id} group={group.name} replyTo={replyTo && preview(replyTo)} cancelReply={() => setReplyTo(undefined)}
        onSend={(m) => { void act(() => api.send(group.id, { ...m, replyTo: replyTo?.id })); setReplyTo(undefined) }} />}
      <div ref={end} className="chat-end" />
    </>
  )
}

export const dayName = (day: number, today: number) =>
  day === today ? 'today' : day === today - 1 ? 'yesterday' : new Date(Date.now() - (today - day) * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Last night's fibi chat. Never mixed in with real messages. */
function Night({ lines, onDelete }: { lines: NightLine[]; onDelete: (id: string) => void }) {
  return (
    <section className="night" aria-labelledby="night-title">
      <h2 id="night-title">while u slept</h2>
      <p className="note">made up. fibis said this, not ur friends.</p>
      <ol>
        {lines.map((l) => (
          <li key={l.id}><Fibi design={l.design} /><p><b>{l.name}’s fibi</b>{l.text}</p>{l.mine && <button className="plain" aria-label={`Delete: ${l.text}`} onClick={() => onDelete(l.id)}>delete</button>}</li>
        ))}
      </ol>
    </section>
  )
}

function Bubble({ m, me, name, quoted, canDelete, run, onReply }: { m: ChatMessage; me: string; name: string; quoted?: string; canDelete: boolean; run: Run; onReply?: () => void }) {
  const [menu, setMenu] = useState<'menu' | 'report' | null>(null)
  const mine = m.from === me
  const ring = COLORS[m.design.color]
  const from = (e: EmoteId) => m.reactions.filter((r) => r.emote === e)
  const pick = (action: () => unknown) => () => { void action(); setMenu(null) }
  return (
    <li className={mine ? 'from-me' : ''} onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null) }}>
      {!mine && <Fibi design={m.design} />}
      <div className="msg">
        <span className={mine ? 'sr' : 'name'}>{name}</span>
        <div className="msg-row">
          <div className={`msg-body ${m.sticker ? 'is-sticker' : ''}`}>
            {quoted && <p className="quoted">{quoted}</p>}
            {m.has_photo && <Photo id={m.id} alt={m.text || `Photo from ${name}`} />}
            {m.sticker && <Emote id={m.sticker} who="me" ring={ring} alt={emoteLabel(m.sticker)} />}
            {m.text && <p>{m.text}</p>}
          </div>
          <button className="react-button" aria-expanded={!!menu} aria-label={`React or reply to ${name}`} onClick={() => setMenu(menu ? null : 'menu')}><Icon name={menu ? 'close' : 'react'} /></button>
        </div>
        {menu === 'menu' && (
          <div className="menu">
            {EMOTES.map((e) => <button key={e} aria-label={emoteLabel(e)} aria-pressed={from(e).some((r) => r.who === me)} onClick={pick(() => run(() => api.react(m.id, e)))}><Emote id={e} who="me" ring={ring} /></button>)}
            {onReply && <button className="word" onClick={pick(onReply)}>reply</button>}
            {canDelete && <button className="word" onClick={pick(() => run(() => api.deleteMessage(m.id)))}>delete</button>}
            {!mine && <button className="word" onClick={() => setMenu('report')}>report</button>}
          </div>
        )}
        {menu === 'report' && <ReportForm person={{ id: m.from, name: m.name }} message={m.id} run={run} onDone={() => setMenu(null)} />}
        <div className="chips">
          {EMOTES.filter((e) => from(e).length).map((e) => (
            <button key={e} aria-pressed={from(e).some((r) => r.who === me)} aria-label={`${emoteLabel(e)}, ${from(e).length}`} onClick={() => void run(() => api.react(m.id, e))}><Emote id={e} who="me" ring={ring} /> {from(e).length}</button>
          ))}
        </div>
      </div>
    </li>
  )
}

const photos = new Map<string, string>()
export const forgetPhotos = () => photos.clear()
function Photo({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState(photos.get(id))
  useEffect(() => {
    if (!src) api.photo(id).then((p) => { if (p?.startsWith('data:image/jpeg')) { photos.set(id, p); setSrc(p) } }, () => {})
  }, [id])
  return src ? <img src={src} alt={alt} /> : <p className="note">loading photo…</p>
}
