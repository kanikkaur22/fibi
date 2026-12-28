import { useEffect, useRef, useState } from 'react'
import { Face, Icon } from '../brand'
import { GROUPS, PEOPLE, type GroupId } from '../content'
import { EMOTES, Emote, emoteLabel, type EmoteId } from '../emotes'
import { chatOn, isPlayed, today, type Message, type Reactions, type State, type Who } from '../game'
import { shrinkPhoto } from '../photo'
import { Hero } from '../ui'
import { ClipVideo } from './Clip'
import { GroupTabs } from './shared'

const nameOf = (who: Who) => (who === 'me' ? 'You' : PEOPLE[who].name)
const preview = (m?: Message) => (!m ? 'Deleted message' : `${nameOf(m.from)}: ${m.text || (m.sticker ? emoteLabel(m.sticker) : m.clip ? 'Clip' : 'Photo')}`)

type Props = {
  state: State; pickGroup: (g: GroupId) => void
  onSend: (message: Omit<Message, 'id' | 'from'>) => void
  onReact: (day: number, id: string, emoji: EmoteId) => void
  onDelete: (day: number, id: string) => void
  goToday: () => void; goPlay: () => void
}

export function Chat({ state, pickGroup, onSend, onReact, onDelete, goToday, goPlay }: Props) {
  const [replyTo, setReplyTo] = useState<Message>()
  const end = useRef<HTMLDivElement>(null)
  const day = today(state)
  const g = state.group
  const days = Object.keys(state.days).map(Number).sort((a, b) => a - b)
    .map((n) => ({ n, messages: chatOn(state, g, n), reactions: state.days[n].reactions ?? {} }))
    .filter((d) => d.messages.length)
  const all = days.flatMap((d) => d.messages)
  const open = isPlayed(day, g)
  const skipped = day.answer && !day.answer.groups.includes(g)

  useEffect(() => { setReplyTo(undefined) }, [g])
  // Land on the newest message, like any chat.
  useEffect(() => { if (all.length) end.current?.scrollIntoView({ block: 'end' }) }, [all.length, g])

  return (
    <>
      <Hero kicker={all.length ? [...GROUPS[g].members.map((p) => PEOPLE[p].name), 'you'].join(', ') : 'Locked'} title={all.length ? GROUPS[g].name : `${GROUPS[g].name} is talking.`} />
      <GroupTabs state={state} pick={pickGroup} />
      <main className="chat">
        {days.map((d) => (
          <section key={d.n} aria-label={`Day ${d.n}`}>
            <h2 className="day-line">Day {d.n}</h2>
            <ol className="messages">
              {d.messages.map((m) => (
                <Bubble
                  key={m.id} message={m} reactions={d.reactions[m.id] ?? {}} quoted={m.replyTo ? preview(all.find((x) => x.id === m.replyTo)) : undefined}
                  onReact={(emoji) => onReact(d.n, m.id, emoji)} onReply={open ? () => setReplyTo(m) : undefined}
                  onDelete={m.from === 'me' ? () => onDelete(d.n, m.id) : undefined}
                />
              ))}
            </ol>
          </section>
        ))}
        {open ? (
          <Composer key={g} group={GROUPS[g].name} replyTo={replyTo && preview(replyTo)} cancelReply={() => setReplyTo(undefined)}
            onSend={(m) => { onSend({ ...m, replyTo: replyTo?.id }); setReplyTo(undefined) }} />
        ) : (
          <div className="stack">
            <p>{skipped ? 'You didn’t post here today, so today’s chat stays shut.' : 'Today’s chat opens once you’ve guessed everyone.'}</p>
            {!skipped && <button className="big" onClick={day.answer ? goPlay : goToday}>{day.answer ? 'Find the fibis' : 'Answer today’s prompt'}</button>}
          </div>
        )}
        <div ref={end} className="chat-end" />
      </main>
    </>
  )
}

function Bubble({ message: m, reactions, quoted, onReact, onReply, onDelete }: {
  message: Message; reactions: Reactions[string]; quoted?: string
  onReact: (emoji: EmoteId) => void; onReply?: () => void; onDelete?: () => void
}) {
  const [menu, setMenu] = useState(false)
  const used = EMOTES.filter((e) => reactions[e]?.length)
  const pick = (action: () => void) => () => { action(); setMenu(false) }
  return (
    <li className={m.from === 'me' ? 'from-me' : ''} onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false) }}>
      {m.from !== 'me' && <Face who={m.from} />}
      <div className="msg">
        <span className={m.from === 'me' ? 'sr' : 'name'}>{nameOf(m.from)}</span>
        <div className="msg-row">
          <div className={`msg-body ${m.sticker ? 'is-sticker' : ''}`}>
            {quoted && <p className="quoted">{quoted}</p>}
            {m.photo && <img src={m.photo} alt={m.text || 'Reaction photo'} />}
            {m.sticker && <Emote id={m.sticker} who={m.from} alt={emoteLabel(m.sticker)} />}
            {m.clip && <ClipVideo id={m.clip} />}
            {m.selfie && m.from !== 'me' && <div className="selfie" role="img" aria-label={`${nameOf(m.from)}’s reaction face`}><Face who={m.from} big /></div>}
            {m.text && <p>{m.text}</p>}
          </div>
          <button className="react-button" aria-expanded={menu} aria-label={`React or reply to ${nameOf(m.from)}`} onClick={() => setMenu(!menu)}>
            <Icon name={menu ? 'close' : 'react'} />
          </button>
        </div>
        {menu && (
          <div className="menu">
            {EMOTES.map((e) => <button key={e} aria-label={emoteLabel(e)} aria-pressed={!!reactions[e]?.includes('me')} onClick={pick(() => onReact(e))}><Emote id={e} who={m.from} /></button>)}
            {onReply && <button className="word" onClick={pick(onReply)}>Reply</button>}
            {onDelete && <button className="word" onClick={pick(onDelete)}>Delete</button>}
          </div>
        )}
        {used.length > 0 && (
          <div className="chips">
            {used.map((e) => (
              <button key={e} aria-pressed={reactions[e]!.includes('me')} aria-label={`${emoteLabel(e)} from ${reactions[e]!.map(nameOf).join(', ')}`} onClick={() => onReact(e)}>
                <Emote id={e} who={m.from} /> {reactions[e]!.length}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}

export function Composer({ group, replyTo, cancelReply, onSend }: {
  group: string; replyTo?: string; cancelReply: () => void; onSend: (m: { text: string; photo?: string; sticker?: EmoteId }) => void
}) {
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<string>()
  const [stickers, setStickers] = useState(false)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (replyTo) input.current?.focus() }, [replyTo])
  // Opening the tray pushes the chat up, so it never covers the message you were reading.
  const tray = useRef<HTMLDivElement>(null)
  useEffect(() => { if (stickers) window.scrollBy(0, tray.current!.offsetHeight + 8) }, [stickers])

  const choose = async (chosen?: File) => {
    if (!chosen) return
    setError('')
    try {
      setPhoto(await shrinkPhoto(chosen))
      input.current?.focus()
    } catch {
      setError('That photo won’t open here. Try a JPEG or PNG.')
    }
  }
  const send = () => {
    if (!text.trim() && !photo) return
    onSend({ text: text.trim(), photo })
    setText('')
    setPhoto(undefined)
  }

  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send() }}>
      {replyTo && <div className="attached"><p>{replyTo}</p><button type="button" aria-label="Cancel reply" onClick={cancelReply}><Icon name="close" /></button></div>}
      {photo && <div className="attached"><img src={photo} alt="Photo to post" /><p>Add a caption, or just send it.</p><button type="button" aria-label="Remove photo" onClick={() => setPhoto(undefined)}><Icon name="close" /></button></div>}
      {stickers && (
        <div ref={tray} className="stickers" role="group" aria-label="Send a sticker">
          {EMOTES.map((e) => <button key={e} type="button" aria-label={`Send ${emoteLabel(e)}`} onClick={() => { onSend({ text: '', sticker: e }); setStickers(false) }}><Emote id={e} who="me" /></button>)}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="composer-row">
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="round-button" aria-label="Post a reaction photo" onClick={() => file.current?.click()}><Icon name="photo" /></button>
        <button type="button" className="round-button" aria-label="fibi stickers" aria-expanded={stickers} onClick={() => setStickers(!stickers)}><Icon name={stickers ? 'close' : 'sticker'} /></button>
        <input ref={input} aria-label={`Message ${group}`} placeholder={photo ? 'caption' : 'say something'} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button className="send" disabled={!text.trim() && !photo}>Send</button>
      </div>
    </form>
  )
}
