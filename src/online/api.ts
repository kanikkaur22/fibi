// Everything fibi asks the database. The rules are enforced there, in supabase/setup.sql.
import { createClient } from '@supabase/supabase-js'
import { copiesPhrase, practiceLines } from '../clone'
import type { Side } from '../content'
import { EMOTES, type EmoteId } from '../emotes'
import { COLORS, EXTRAS, EYES, PLAIN, type Design } from '../fibi'
import { KEY, URL } from './config'

export type Person = { id: string; name: string; design: Design }
export type Group = {
  id: string; name: string; code: string; mine: boolean; started: boolean; size: number; members: Person[]
  pass_on: string | null // a starter code to give away, when that setting is on
}
export type Prompt = { text: string; sides: [string, string] }
export type PastAnswer = { day: number; prompt: string; sides: [string, string]; prompt_id: number | null; side: Side; text: string; fibi: string | null; fibi_base: number | null; groups: string[]; fake: string | null; fake_by: { id: string; name: string } | null }
export type MyStuff = {
  id: string; day: number; prompt: Prompt; guessed_before: boolean
  profile: { name: string; design: Design; fibi_on: boolean; fibi_asked: boolean; fakes_on: boolean; fakes_asked: boolean } | null
  groups: Group[]
  answers: PastAnswer[]
  knows_me: (Person & { knew: number; of: number })[]
  blocked: { id: string; name: string }[]
}
export type Friend = {
  id: string; groups: string[]; side: Side
  status: 'ready' | 'guessed' | 'open' | 'wrote' // open = no fibi, so nothing to guess. wrote = you wrote their fake
  fake_by: string | null
  correct: boolean | null; late: boolean; real: string | null; fibi: string | null
}
export type Board = { day: number; waiting: number; friends: Friend[]; job: { id: string; side: Side } | null; guessed_me: { id: string; fooled: boolean; groups: string[] }[] }
export type ChatMessage = {
  id: string; from: string; name: string; design: Design; day: number; text: string; sticker: EmoteId | null
  has_photo: boolean; reply_to: string | null; reactions: { emote: EmoteId; who: string }[]
}

export type NightLine = { id: string; name: string; design: Design; mine: boolean; text: string }
type Answer = { ok: true; name?: string; group?: string } | { ok: false; message: string }

export const supabase = createClient(URL, KEY)

async function call<T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (!error) return data as T
  // P0001 is one of our own sentences from setup.sql, written to be read by people.
  throw new Error(error.code === 'P0001' ? error.message : navigator.onLine ? 'that didn’t go through. try again' : 'ur offline')
}

/** For the calls that say no politely instead of failing. */
async function ask(name: string, args: Record<string, unknown>) {
  const answer = await call<Answer>(name, args)
  if (!answer.ok) throw new Error(answer.message)
  return answer
}

/** Falls back to a plain fibi if a design has a part this version doesn't know. */
const clean = (d: Design): Design =>
  d && Object.hasOwn(COLORS, d.color) && Object.hasOwn(EYES, d.eye) && Object.hasOwn(EXTRAS, d.extra) ? d : PLAIN
const cleanAll = <T extends { design: Design }>(list: T[]): T[] => list.map((p) => ({ ...p, design: clean(p.design) }))

export const api = {
  async myStuff() {
    const s = await call<MyStuff>('my_stuff')
    return {
      ...s, profile: s.profile && { ...s.profile, design: clean(s.profile.design) }, knows_me: cleanAll(s.knows_me),
      groups: s.groups.map((g) => ({ ...g, members: cleanAll(g.members) })),
    }
  },
  startProfile: (name: string) => call('start_profile', { p_name: name, p_old_enough: true }),
  saveProfile: (p: NonNullable<MyStuff['profile']>) => call('save_profile', { p_name: p.name, p_design: p.design, p_fibi_on: p.fibi_on, p_fakes_on: p.fakes_asked ? p.fakes_on : null }),
  peekInvite: (token: string) => ask('peek_invite', { p_token: token }),
  joinGroup: (token: string) => ask('join_group', { p_token: token }),
  startGroup: (code: string, name: string) => ask('start_group', { p_code: code, p_name: name }),
  resetLink: (group: string) => call('reset_link', { p_group: group }),
  leaveGroup: (group: string) => call('leave_group', { p_group: group }),
  removeMember: (group: string, user: string) => call('remove_member', { p_group: group, p_user: user }),
  board: () => call<Board>('board'),
  async postAnswer(me: MyStuff, side: Side, text: string, groups: string[]) {
    const lines = me.profile?.fibi_on ? fibiLines(me, await call<string[]>('fibi_lines', { p_side: side }), side, text, groups) : []
    return call('post_answer', { p_day: me.day, p_side: side, p_text: text, p_groups: groups, p_fibi: lines })
  },
  shareAnswer: (group: string) => call('share_answer', { p_group: group }),
  openRound: (target: string) => call<{ side: Side; lines: [string, string] }>('open_round', { p_target: target }),
  guess: (target: string, pick: number | null) => call<{ correct: boolean; late: boolean; real: 0 | 1; fake_by: string | null }>('guess', { p_target: target, p_pick: pick }),
  async chat(group: string) {
    const { opener, messages } = await call<{ opener: string | null; messages: ChatMessage[] }>('chat', { p_group: group })
    return { opener, messages: cleanAll(messages).map((m) => ({ ...m, sticker: m.sticker && EMOTES.includes(m.sticker) ? m.sticker : null })) }
  },
  night: async (group: string) => cleanAll(await call<NightLine[]>('night', { p_group: group })),
  deleteNightLine: (id: string) => call('delete_night_line', { p_line: id }),
  photo: (message: string) => call<string | null>('photo', { p_message: message }),
  send: (group: string, m: { text: string; photo?: string; sticker?: EmoteId; replyTo?: string }) =>
    call('send_message', { p_group: group, p_text: m.text, p_sticker: m.sticker ?? null, p_photo: m.photo ?? null, p_reply_to: m.replyTo ?? null }),
  deleteMessage: (id: string) => call('delete_message', { p_message: id }),
  react: (id: string, emote: EmoteId) => call('react', { p_message: id, p_emote: emote }),
  writeFake: (target: string, text: string) => call('write_fake', { p_target: target, p_text: text }),
  deleteFake: (day: number) => call('delete_fake', { p_day: day }),
  deleteFibiLine: (day: number) => call('delete_fibi_line', { p_day: day }),
  block: (user: string, on: boolean) => call('block_person', { p_user: user, p_on: on }),
  report: (user: string, message: string | null, reason: string) => call('report_person', { p_user: user, p_message: message, p_reason: reason }),
  deleteAccount: () => call('delete_my_account'),
}

/**
 * What your fibi could say today, best first. It learns how you type from up to 15 answers,
 * and only ones every group you're posting to has already seen. Today's counts for style.
 */
function fibiLines(me: MyStuff, ready: string[], side: Side, text: string, groups: string[]) {
  const seen = me.answers.filter((a) => groups.every((g) => a.groups.includes(g))).slice(0, 14).reverse()
  const past = [...seen.map((a) => a.text), text]
  const now = me.answers.filter((a) => a.prompt === me.prompt.text && a.side === side)
  const lastUsed = (base: number) => now.find((a) => a.fibi_base === base)?.day ?? -Infinity
  return practiceLines(ready, past)
    .filter((l) => !copiesPhrase(l.text, past))
    // Lines it hasn't said come first, then whichever it said longest ago.
    .sort((a, b) => (lastUsed(a.base) === lastUsed(b.base) ? 0 : lastUsed(a.base) - lastUsed(b.base)))
}

export type AdminPrompt = { id: number; text: string; sides: [string, string]; lines: [string[], string[]]; live: boolean; by_ai: boolean; last_day: number | null; a: number; b: number; messages: number }
export type AdminHome = {
  day: number; groups_get_code: boolean; reports: number
  codes: { code: string; note: string; off: boolean; used: boolean; passed_on: boolean }[]
  prompts: AdminPrompt[]
  funnel: Record<'link_opens' | 'joined' | 'opened' | 'answered' | 'finished' | 'chatted' | 'could_return' | 'returned', number>
}
export const admin = {
  home: () => call<AdminHome>('admin_home'),
  newCode: (note: string) => call<string>('admin_new_code', { p_note: note }),
  codeOff: (code: string, off: boolean) => call('admin_code_off', { p_code: code, p_off: off }),
  groupsGetCode: (on: boolean) => call('admin_groups_get_code', { p_on: on }),
  savePrompt: (p: Pick<AdminPrompt, 'text' | 'sides' | 'lines' | 'live'> & { id: number | null }) =>
    call('admin_save_prompt', { p_id: p.id, p_text: p.text, p_side_a: p.sides[0], p_side_b: p.sides[1], p_lines: p.lines, p_live: p.live }),
  order: (ids: number[]) => call('admin_order_prompts', { p_ids: ids }),
  deletePrompt: (id: number) => call('admin_delete_prompt', { p_id: id }),
}
