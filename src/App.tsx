import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { GROUPS, STARTERS, VOICES, type GroupId, type Side } from './content'
import { Icon, MyFibi } from './brand'
import { hash } from './clone'
import { EMOTES } from './emotes'
import { PLAIN } from './fibi'
import {
  addMessage, applyLiveLine, clipIds, deleteCloneLine, deleteMessage, isPlayed, leftToGuess, load, newId, newState, noteAiFailed, openGroups, pastAnswers,
  postAnswer, promptIndex, react, reactToFriend, save, setClip, setToday, today, type Message, type State, type Tab,
} from './game'
import { pruneClips } from './clips'
import { useEyesFollow } from './eyes'
import { checkLive, writeLine } from './live'
import { useKeyboard } from './keyboard'
import { useRecorder } from './recorder'
import { resetTimers } from './timer'
import { Chat } from './screens/Chat'
import { Me } from './screens/Me'
import { Onboarding } from './screens/Onboarding'
import { Play } from './screens/Play'
import { Results } from './screens/Results'
import { Today } from './screens/Today'

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'play', label: 'Play' },
  { id: 'results', label: 'Results' },
  { id: 'chat', label: 'Chats' },
  { id: 'me', label: 'Me' },
]

export function App() {
  const [state, update] = useState<State>(load)
  const [live, setLive] = useState(false)
  useKeyboard()
  useEyesFollow()
  const rec = useRecorder(({ id, group, day }) => update((s) => setClip(s, day, { id, group })))
  const clips = clipIds(state).join()
  useEffect(() => { pruneClips(clips.split(',')).catch(() => {}) }, [clips])
  const [saved, setSaved] = useState(true)
  useEffect(() => setSaved(save(state)), [state])
  // Checked again on every tab change, so adding a key or starting the server is noticed.
  useEffect(() => { void checkLive().then(setLive) }, [state.tab])

  const go = (tab: Tab) => update((s) => ({ ...s, tab }))
  const pickGroup = (group: GroupId) => update((s) => ({ ...s, group }))
  const nextDay = () => update((s) => ({ ...s, day: s.day + 1, tab: 'today', group: openGroups[0] }))

  // Posting is instant with fibi (demo mode). If live mode is on, better lines swap in a moment later.
  const post = (side: Side, text: string, groups: GroupId[]) => {
    update((s) => postAnswer(s, { side, text, groups }))
    if (!live || !state.cloneOn) return
    const day = state.day
    for (const g of groups) {
      writeLine({ prompt: promptIndex(day), side, past: pastAnswers(state, g) })
        .then((line) => update((s) => applyLiveLine(s, day, g, line)))
        .catch((e: Error) => update((s) => noteAiFailed(s, day, e.message)))
    }
  }

  const playAndRecord = () => {
    const day = today(state)
    const group = day.answer?.groups.find((g) => leftToGuess(day, g).length)
    if (!group) return
    // Show the Play screen first: the camera preview has to exist before the camera starts.
    flushSync(() => update((s) => ({ ...s, tab: 'play', group })))
    void rec.start(group, state.day)
  }

  const send = (message: Omit<Message, 'id' | 'from'>) => {
    const { group: g, day } = state
    const id = newId()
    const { members } = GROUPS[g]
    const turn = (today(state).chat[g]?.length ?? 0) + day
    const friend = (i: number) => members[(turn + i) % members.length]
    // Skip fake replies if you moved on, reset, or deleted the message while they were "typing".
    const later = (ms: number, change: (s: State) => State) => setTimeout(() => update((s) =>
      s.day === day && today(s).chat[g]?.some((m) => m.id === id) ? change(s) : s), ms)

    update((s) => addMessage(s, g, { ...message, id, from: 'me' }))
    later(700, (s) => react(s, day, id, EMOTES[hash(id) % EMOTES.length], friend(1)))
    const visual = message.photo || message.clip
    if (visual) later(1100, (s) => react(s, day, id, EMOTES[hash(id) % EMOTES.length], friend(2)))
    later(1500, (s) => {
      // Send a sticker, get one back in their color.
      if (message.sticker) return addMessage(s, g, { id: newId(), from: friend(0), text: '', sticker: EMOTES[hash(`${id} back`) % EMOTES.length] })
      const lines = visual ? VOICES[friend(0)].photo : VOICES[friend(0)].replies
      return addMessage(s, g, { id: newId(), from: friend(0), text: lines[turn % lines.length], replyTo: visual ? id : undefined })
    })
  }

  if (!state.sampleDone || state.starters.length < STARTERS.length) {
    return <div className="app"><Onboarding state={state} update={update} /></div>
  }

  return (
    <MyFibi value={state.design ?? PLAIN}>
    <div className="app has-nav">
      <div className="screen" key={state.tab}>
        {state.tab === 'today' && <Today key={state.day} state={state} onPost={post} onPlay={() => go(today(state).answer!.groups.every((g) => isPlayed(today(state), g)) ? 'results' : 'play')} onRecord={playAndRecord} onNextDay={nextDay} />}
        {state.tab === 'play' && (
          <Play
            state={state} rec={rec} pickGroup={pickGroup} onEmoji={(p, emoji) => update((s) => reactToFriend(s, s.group, p, emoji))} onDone={() => go('results')} goToday={() => go('today')}
            onGuess={(p, correct, late) => update((s) => setToday(s, { guesses: { ...today(s).guesses, [p]: correct }, ...(late && { late: [...(today(s).late ?? []), p] }) }))}
          />
        )}
        {state.tab === 'results' && <Results
          state={state} pickGroup={pickGroup} savingClip={rec.status === 'saving'}
          onPostClip={() => {
            const { clip } = today(state)
            if (!clip) return
            send({ text: 'me playing today', clip: clip.id })
            update((s) => ({ ...setClip(s, s.day, undefined), tab: 'chat' }))
          }}
          onDeleteClip={() => update((s) => setClip(s, s.day, undefined))}
          goToday={() => go('today')} goPlay={() => go('play')} goChat={() => go('chat')} onNextDay={nextDay} />}
        {state.tab === 'chat' && (
          <Chat
            state={state} pickGroup={pickGroup} onSend={send} goToday={() => go('today')} goPlay={() => go('play')}
            onReact={(n, id, emoji) => update((s) => react(s, n, id, emoji, 'me'))}
            onDelete={(n, id) => update((s) => deleteMessage(s, s.group, n, id))}
          />
        )}
        {state.tab === 'me' && (
          <Me
            state={state} live={live}
            onToggle={() => update((s) => ({ ...s, cloneOn: !s.cloneOn }))}
            onDelete={(day, g) => update((s) => deleteCloneLine(s, day, g))}
            onDesign={(design) => update((s) => ({ ...s, design }))}
            onReset={() => { resetTimers(); update(newState()) }}
          />
        )}
      </div>
      {!saved && <p className="warning" role="alert">This browser is out of space, so new changes won’t survive a refresh. Delete a photo to make room.</p>}
      <nav aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} aria-current={state.tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.id} />{t.label}
          </button>
        ))}
      </nav>
    </div>
    </MyFibi>
  )
}
