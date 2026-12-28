import { GROUPS, GROUP_IDS, MIN_GROUP_SIZE, PROMPTS, VOICES, type GroupId, type PersonId, type Side } from './content'
import { EMOTES, type EmoteId } from './emotes'
import type { Design } from './fibi'
import { copiesPhrase, hash, practiceClone } from './clone'

export type Tab = 'today' | 'play' | 'results' | 'chat' | 'me'
export type Answer = { side: Side; text: string; groups: GroupId[] }
export type CloneLine = { text: string; source: 'practice' | 'live' }
export type Who = PersonId | 'me'
export type Message = {
  id: string
  from: Who
  text: string
  photo?: string // a shrunken JPEG, stored as text
  clip?: string // id of a recording kept on this device
  sticker?: EmoteId
  selfie?: boolean // the fake friends' version of a photo
  replyTo?: string
}
export type Reactions = Record<string, Partial<Record<EmoteId, Who[]>>> // message id -> emote -> who

export type Day = {
  answer?: Answer
  /** true = you picked the real friend. One entry per friend, shared by every group they're in. */
  guesses: Partial<Record<PersonId, boolean>>
  /** Friends you ran out of time on. They count as missed. */
  late?: PersonId[]
  /** Your clone writes a separate line for each group. */
  myClone: Partial<Record<GroupId, CloneLine>>
  chat: Partial<Record<GroupId, Message[]>>
  reactions?: Reactions
  /** Why the AI couldn't write today, if it couldn't. The demo mode line was kept. */
  aiFailed?: string
  /** A recording you haven't posted yet. */
  clip?: { id: string; group: GroupId }
}

export type State = {
  version: 1
  sampleDone: boolean
  starters: Answer[]
  day: number // starts at 1
  days: Record<number, Day>
  cloneOn: boolean
  /** How you designed your fibi. Missing until you change it. */
  design?: Design
  /** Fingerprints of deleted clone lines, so they never come back. The text itself is gone. */
  banned: number[]
  tab: Tab
  group: GroupId
}

const KEY = 'not-me-demo'

export const newState = (): State => ({
  version: 1, sampleDone: false, starters: [], day: 1, days: {}, cloneOn: true, banned: [], tab: 'today', group: 'lunch',
})

/** Early versions used regular emoji. Swap those reactions for the matching fibi ones. */
function modernize(s: State): State {
  const old: Record<string, EmoteId> = { '😭': 'crying', '💀': 'dead', '👀': 'side-eye', '🔥': 'shook', '💚': 'obsessed' }
  for (const day of Object.values(s.days)) {
    for (const reactions of Object.values(day.reactions ?? {})) {
      for (const key of Object.keys(reactions).filter((k) => !EMOTES.includes(k as EmoteId))) {
        const who = (reactions as Record<string, Who[]>)[key]
        if (old[key]) reactions[old[key]] = [...new Set([...(reactions[old[key]] ?? []), ...who])]
        delete (reactions as Record<string, Who[]>)[key]
      }
    }
  }
  return s
}

export function load(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved?.version === 1) return modernize(saved)
  } catch { /* unreadable or blocked storage: start fresh */ }
  return newState()
}

/** False when the browser is out of room (usually photos) or blocks storage. */
export function save(state: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export const emptyDay = (): Day => ({ guesses: {}, myClone: {}, chat: {} })
export const today = (s: State): Day => s.days[s.day] ?? emptyDay()
export const promptIndex = (day: number) => (day - 1) % PROMPTS.length
export const setToday = (s: State, change: Partial<Day>): State => ({
  ...s, days: { ...s.days, [s.day]: { ...today(s), ...change } },
})

/** A group's game only starts once it has enough people, counting you. */
export const isOpen = (g: GroupId) => GROUPS[g].members.length + 1 >= MIN_GROUP_SIZE

export const openGroups = GROUP_IDS.filter(isOpen)
export const friendsIn = (groups: GroupId[]): PersonId[] => [...new Set(groups.flatMap((g) => GROUPS[g].members))]
export const leftToGuess = (day: Day, g: GroupId) => GROUPS[g].members.filter((p) => day.guesses[p] === undefined)
export const isPlayed = (day: Day, g: GroupId) => !!day.answer?.groups.includes(g) && leftToGuess(day, g).length === 0

/** What a group's clone may learn from: earlier answers you shared with that group, nothing else. */
export function pastAnswers(s: State, g: GroupId): string[] {
  const earlier = Object.entries(s.days).filter(([n]) => Number(n) < s.day).map(([, d]) => d.answer)
  return [...s.starters, ...earlier].filter((a): a is Answer => !!a?.groups.includes(g)).map((a) => a.text)
}

export function postAnswer(s: State, answer: Answer): State {
  const myClone: Day['myClone'] = {}
  if (s.cloneOn) {
    const used = new Set(Object.values(s.days).flatMap((d) => Object.values(d.myClone).map((l) => l.text)))
    answer.groups.forEach((g, variant) => {
      const past = pastAnswers(s, g)
      const text = practiceClone({
        prompt: promptIndex(s.day), side: answer.side, past, variant,
        isUsed: (line) => used.has(line),
        isBanned: (line) => s.banned.includes(hash(line)) || copiesPhrase(line, [...past, answer.text]),
      })
      if (text) myClone[g] = { text, source: 'practice' }
    })
  }
  return { ...setToday(s, { answer, myClone }), group: answer.groups[0] }
}

/** Swap in a live line, unless the round moved on or the line was deleted while we waited. */
export function applyLiveLine(s: State, day: number, g: GroupId, text: string): State {
  if (s.day !== day || !s.cloneOn || !today(s).myClone[g] || isPlayed(today(s), g) || s.banned.includes(hash(text))) return s
  return setToday(s, { myClone: { ...today(s).myClone, [g]: { text, source: 'live' } } })
}

export const noteAiFailed = (s: State, n: number, reason: string): State => changeDay(s, n, () => ({ aiFailed: reason }))

export function deleteCloneLine(s: State, day: number, g: GroupId): State {
  const record = s.days[day]
  const line = record?.myClone[g]
  if (!line) return s
  const { [g]: _gone, ...rest } = record.myClone
  return { ...s, banned: [...s.banned, hash(line.text)], days: { ...s.days, [day]: { ...record, myClone: rest } } }
}

/** Which of these groups' friends your fibi fooled. null = it didn't play. */
export function myCloneResult(s: State, groups: GroupId[], n = s.day) {
  const playing = groups.filter((g) => s.cloneOn && s.days[n]?.myClone[g])
  if (!playing.length) return null
  const friends = friendsIn(playing)
  return { friends, fooled: friends.filter((p) => hash(`${p} guesses you on day ${n}`) % 100 < 60) }
}

/** How often each friend could tell you from your fibi, best first. */
export function whoKnowsYou(s: State) {
  const tally = new Map<PersonId, { knew: number; of: number }>()
  let days = 0
  for (const [n, day] of Object.entries(s.days)) {
    const mine = myCloneResult(s, (day.answer?.groups ?? []).filter((g) => isPlayed(day, g)), Number(n))
    if (!mine) continue
    days++
    for (const p of mine.friends) {
      const t = tally.get(p) ?? { knew: 0, of: 0 }
      tally.set(p, { knew: t.knew + (mine.fooled.includes(p) ? 0 : 1), of: t.of + 1 })
    }
  }
  const friends = [...tally].map(([person, t]) => ({ person, ...t })).sort((a, b) => b.knew / b.of - a.knew / a.of || b.knew - a.knew)
  return { days, friends }
}

export const quipIndex = (person: PersonId, seed: string) => hash(`quip ${person} ${seed}`)

/** One day of a group's chat: friends reacting to how it went, then everything sent since. */
export function chatOn(s: State, g: GroupId, n: number): Message[] {
  const day = s.days[n]
  if (!day || !isPlayed(day, g)) return []
  const mine = myCloneResult(s, [g], n)
  const members = GROUPS[g].members
  const opening = members.map((_, i): Message => {
    const from = members[(i + n) % members.length]
    const voice = VOICES[from]
    const lines = mine && i % 2 === 1
      ? mine.fooled.includes(from) ? voice.fellForYours : voice.spottedYours
      : day.late?.includes(from) ? voice.late : day.guesses[from] ? voice.caught : voice.fooled
    // One past the line they said right after your tap, so nobody repeats themselves.
    return { id: `${g}-${n}-${i}`, from, text: lines[(quipIndex(from, `day ${n}`) + 1) % lines.length], selfie: i === 1 }
  })
  const sent = (day.chat[g] ?? []).map((m, i) => ({ ...m, id: m.id ?? `${g}-${n}-sent-${i}` }))
  return [...opening, ...sent]
}

/** Every recording the game still points to. */
export const clipIds = (s: State): string[] => Object.values(s.days).flatMap((d) => [
  ...(d.clip ? [d.clip.id] : []),
  ...Object.values(d.chat).flat().flatMap((m) => (m.clip ? [m.clip] : [])),
])

const changeDay = (s: State, n: number, change: (d: Day) => Partial<Day>): State =>
  s.days[n] ? { ...s, days: { ...s.days, [n]: { ...s.days[n], ...change(s.days[n]) } } } : s

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export const addMessage = (s: State, g: GroupId, message: Message): State =>
  changeDay(s, s.day, (d) => ({ chat: { ...d.chat, [g]: [...(d.chat[g] ?? []), message] } }))

export const deleteMessage = (s: State, g: GroupId, n: number, id: string): State =>
  changeDay(s, n, (d) => {
    const { [id]: _gone, ...reactions } = d.reactions ?? {}
    return { chat: { ...d.chat, [g]: d.chat[g]?.filter((m) => m.id !== id) }, reactions }
  })

export const setClip = (s: State, n: number, clip: Day['clip']): State => changeDay(s, n, () => ({ clip }))

/** Emoji thrown during a round land on that friend's message in the chat. */
export function reactToFriend(s: State, g: GroupId, person: PersonId, emoji: EmoteId): State {
  const { members } = GROUPS[g]
  const i = members.findIndex((_, i) => members[(i + s.day) % members.length] === person)
  const id = `${g}-${s.day}-${i}`
  return today(s).reactions?.[id]?.[emoji]?.includes('me') ? s : react(s, s.day, id, emoji, 'me')
}

/** Add your emoji, or take it back if it's already there. */
export const react = (s: State, n: number, id: string, emoji: EmoteId, who: Who): State =>
  changeDay(s, n, (d) => {
    const now = d.reactions?.[id]?.[emoji] ?? []
    const next = now.includes(who) ? now.filter((w) => w !== who) : [...now, who]
    return { reactions: { ...d.reactions, [id]: { ...d.reactions?.[id], [emoji]: next } } }
  })
