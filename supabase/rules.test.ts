// Checks the database rules: node --test supabase/rules.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { testDb } from './testdb.ts'

const fibi = (...texts: string[]) => texts.map((text, base) => ({ base, text }))
const design = { color: 'pink', eye: 'side', extra: 'halo' }

async function world() {
  const t = await testDb()
  const person = async (name: string, on = true) => {
    const id = await t.addUser(null)
    await t.rpc(id, 'start_profile', { p_name: name, p_old_enough: true })
    await t.rpc(id, 'save_profile', { p_name: name, p_design: design, p_fibi_on: on, p_fakes_on: false })
    return id
  }
  const boss = await t.addUser('boss@test')
  await t.db.query('insert into fibi.admins values ($1)', [boss])
  const newCode = (note = '') => t.rpc(boss, 'admin_new_code', { p_note: note })
  const [ana, ben, cy, eve, dot] = [await person('ana'), await person('ben'), await person('cy'), await person('eve'), await person('dot', false)]
  const lunch = (await t.rpc(ana, 'start_group', { p_code: await newCode(), p_name: 'lunch' })).group
  const bio = (await t.rpc(ana, 'start_group', { p_code: await newCode(), p_name: 'bio' })).group
  const code = async (g: string) => (await t.rpc(ana, 'my_stuff')).groups.find((x: any) => x.id === g).code
  for (const who of [ben, cy, dot]) await t.rpc(who, 'join_group', { p_token: await code(lunch) })
  await t.rpc(ben, 'join_group', { p_token: (await code(bio)).toLowerCase() })
  await t.db.query('update fibi.groups set started_at = now() where id = $1', [bio]) // most tests don't need four people in here
  const day = (await t.rpc(ana, 'my_stuff')).day
  const post = (who: string, text: string, groups: string[], lines = fibi(`fibi ${text}`)) =>
    t.rpc(who, 'post_answer', { p_day: day, p_side: 0, p_text: text, p_groups: groups, p_fibi: lines })
  const say = (who: string, g: string, text: string, more = {}) => t.rpc(who, 'send_message', { p_group: g, p_text: text, p_sticker: null, p_photo: null, p_reply_to: null, ...more })
  return { ...t, person, boss, newCode, ana, ben, cy, eve, dot, lunch, bio, code, day, post, say }
}

test('tables and helpers are out of reach, and signed-out people can call nothing', async () => {
  const w = await world()
  for (const role of ['anon', 'authenticated']) {
    for (const sql of ['select * from fibi.answers', 'select * from fibi.rounds', 'select fibi.today()', `select fibi.shared('${w.ana}', '${w.ben}', 1)`]) {
      await assert.rejects(w.db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(sql) }), /permission denied/)
    }
  }
  const { rows } = await w.db.query<{ n: string; anon: boolean; user: boolean; path: string[] }>(`select proname n, has_function_privilege('anon', oid, 'execute') anon,
    has_function_privilege('authenticated', oid, 'execute') "user", proconfig path from pg_proc where pronamespace = 'public'::regnamespace`)
  assert.equal(rows.length, 35)
  for (const f of rows) { assert.equal(f.anon, f.n === 'peek_invite', f.n); assert.equal(f.user, true, f.n); assert.deepEqual(f.path, ['search_path=""'], f.n) }
  await assert.rejects(w.rpc(null, 'my_stuff'), /permission denied/)
  const rls = await w.db.query(`select 1 from pg_class where relnamespace = 'fibi'::regnamespace and relkind = 'r' and not relrowsecurity`)
  assert.equal(rls.rows.length, 0)
})

test('under 13 cannot join, and half-made accounts can do nothing', async () => {
  const w = await world()
  const kid = await w.addUser('kid@test')
  await assert.rejects(w.rpc(kid, 'start_profile', { p_name: 'kid', p_old_enough: false }), /13 and up/)
  await assert.rejects(w.rpc(kid, 'start_group', { p_code: 'x', p_name: 'x' }), /finish signing up/)
  assert.equal((await w.rpc(kid, 'my_stuff')).profile, null)
})

test('nothing shows until you post, and the board never says which is real', async () => {
  const w = await world()
  await w.post(ben(w), 'ben real', [w.lunch, w.bio])
  let b = await w.rpc(w.ana, 'board')
  assert.equal(b.waiting, 1)
  assert.deepEqual(b.friends, [])
  await assert.rejects(w.rpc(w.ana, 'open_round', { p_target: w.ben }), /can’t guess/)
  await w.post(w.ana, 'ana real', [w.lunch, w.bio])
  b = await w.rpc(w.ana, 'board')
  assert.equal(b.friends.length, 1, 'one row, even with two shared groups')
  assert.equal(b.friends[0].groups.length, 2)
  assert.doesNotMatch(JSON.stringify(b), /ben real/)
  const r = await w.rpc(w.ana, 'open_round', { p_target: w.ben })
  assert.deepEqual([...r.lines].sort(), ['ben real', 'fibi ben real'])
  assert.deepEqual(Object.keys(r).sort(), ['lines', 'side'])
  assert.deepEqual((await w.rpc(w.ana, 'open_round', { p_target: w.ben })).lines, r.lines, 'reopening keeps the order')
})
const ben = (w: { ben: string }) => w.ben

test('the first guess is final, running out of time counts as a miss', async () => {
  const w = await world()
  for (const [who, t] of [[w.ana, 'a'], [w.ben, 'b'], [w.cy, 'c']]) await w.post(who, t, [w.lunch])
  await assert.rejects(w.rpc(w.ana, 'guess', { p_target: w.ben, p_pick: 0 }), /open the round/)
  const { lines } = await w.rpc(w.ana, 'open_round', { p_target: w.ben })
  const real = lines.indexOf('b')
  assert.deepEqual(await w.rpc(w.ana, 'guess', { p_target: w.ben, p_pick: 1 - real }), { correct: false, late: false, real, fake_by: null })
  assert.equal((await w.rpc(w.ana, 'guess', { p_target: w.ben, p_pick: real })).correct, false, 'no second try')
  await w.rpc(w.ana, 'open_round', { p_target: w.cy })
  assert.deepEqual(Object.entries(await w.rpc(w.ana, 'guess', { p_target: w.cy, p_pick: null })).slice(0, 2), [['correct', false], ['late', true]])
  const r = await w.rpc(w.cy, 'open_round', { p_target: w.ben })
  assert.equal((await w.rpc(w.cy, 'guess', { p_target: w.ben, p_pick: r.lines.indexOf('b') })).correct, true)
  const mine = await w.rpc(w.ben, 'board')
  assert.deepEqual(mine.guessed_me.map((g: any) => g.fooled).sort(), [false, true])
  assert.equal((await w.rpc(w.ben, 'my_stuff')).knows_me[0].name, 'cy')
})

test('strangers get nothing', async () => {
  const w = await world()
  await w.post(w.ana, 'a', [w.lunch])
  await w.say(w.ana, w.lunch, 'secret')
  const id = (await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages[0].id
  await assert.rejects(w.rpc(w.eve, 'chat', { p_group: w.lunch }), /not in that group/)
  await assert.rejects(w.rpc(w.eve, 'react', { p_message: id, p_emote: 'dead' }), /gone/)
  await assert.rejects(w.say(w.eve, w.lunch, 'hi'), /answer today/)
  await assert.rejects(w.post(w.eve, 'e', [w.lunch]), /ur groups|pick a group/)
  await assert.rejects(w.rpc(w.eve, 'report_person', { p_user: w.ana, p_message: id, p_reason: 'x' }), /in ur groups/)
  await w.rpc(w.eve, 'delete_message', { p_message: id })
  assert.equal((await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages.length, 1)
  for (const name of ['night', 'reset_link', 'share_answer']) await assert.rejects(w.rpc(w.eve, name, { p_group: w.lunch }), /not in|only whoever|isn’t ready/, name)
  assert.deepEqual((await w.rpc(w.eve, 'my_stuff')).groups, [])
})

test('answering only one group keeps the other locked', async () => {
  const w = await world()
  await w.post(w.ana, 'a', [w.bio])
  await w.post(w.ben, 'b', [w.lunch])
  assert.deepEqual((await w.rpc(w.ana, 'board')).friends, [])
  await assert.rejects(w.say(w.ana, w.lunch, 'hi'), /answer today/)
  await w.say(w.ben, w.lunch, 'spoiler')
  assert.deepEqual((await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages, [], 'today’s chat stays shut')
  await assert.rejects(w.post(w.ana, 'again', [w.lunch]), /already answered/)
})

test('two fibis in a group never use the same ready-made line', async () => {
  const w = await world()
  await w.post(w.ana, 'a', [w.lunch], fibi('one', 'two', 'three'))
  await w.post(w.ben, 'b', [w.lunch], fibi('one', 'two', 'three'))
  assert.equal((await w.rpc(w.ana, 'my_stuff')).answers[0].fibi, 'one')
  assert.equal((await w.rpc(w.ben, 'my_stuff')).answers[0].fibi, 'two')
})

test('no fibi without a yes, and turning it off or deleting the line removes it', async () => {
  const w = await world()
  await w.rpc(w.ana, 'save_profile', { p_name: 'ana', p_design: design, p_fibi_on: false, p_fakes_on: false })
  await w.post(w.ana, 'a', [w.lunch]); await w.post(w.ben, 'b', [w.lunch]); await w.post(w.cy, 'c', [w.lunch])
  const seen = async (who: string) => (await w.rpc(w.ben, 'board')).friends.find((f: any) => f.id === who)
  assert.deepEqual([(await seen(w.ana)).status, (await seen(w.ana)).real], ['open', 'a'])
  assert.equal((await seen(w.cy)).status, 'ready')
  await w.rpc(w.cy, 'delete_fibi_line', { p_day: w.day })
  assert.equal((await seen(w.cy)).status, 'open')
  await assert.rejects(w.rpc(w.ana, 'save_profile', { p_name: 'ana', p_design: { ...design, x: '<svg>' }, p_fibi_on: true, p_fakes_on: false }), /design/)
})

test('chat: replies, reactions, photos, deleting', async () => {
  const w = await world()
  for (const who of [w.ana, w.ben]) await w.post(who, 'x', [w.lunch, w.bio])
  await w.say(w.ben, w.lunch, 'hey')
  const chat = async () => (await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages
  const [m] = await chat()
  await w.say(w.ana, w.lunch, '', { p_photo: 'data:image/jpeg;base64,AAAA', p_reply_to: m.id })
  await w.rpc(w.ana, 'react', { p_message: m.id, p_emote: 'dead' })
  let all = await chat()
  assert.equal(all[1].reply_to, m.id); assert.equal(all[1].has_photo, true); assert.equal(all[0].reactions.length, 1)
  assert.equal(await w.rpc(w.ben, 'photo', { p_message: all[1].id }), 'data:image/jpeg;base64,AAAA')
  assert.equal(await w.rpc(w.cy, 'photo', { p_message: all[1].id }), null, 'cy hasn’t posted today')
  assert.equal(await w.rpc(w.eve, 'photo', { p_message: all[1].id }), null)
  await w.rpc(w.ana, 'react', { p_message: m.id, p_emote: 'dead' })
  assert.equal((await chat())[0].reactions.length, 0, 'tapping again takes it back')
  await assert.rejects(w.say(w.ana, w.lunch, '', { p_photo: 'https://evil.example/x.jpg' }))
  await assert.rejects(w.say(w.ana, w.lunch, ''))
  await w.say(w.ana, w.bio, 'other room', { p_reply_to: m.id })
  assert.equal((await w.rpc(w.ana, 'chat', { p_group: w.bio })).messages[0].reply_to, null, 'can’t reply across groups')
  await w.rpc(w.ben, 'delete_message', { p_message: all[1].id })
  assert.equal((await chat()).length, 2, 'ben can’t delete ana’s')
  await w.rpc(w.ana, 'delete_message', { p_message: m.id })
  assert.equal((await chat()).length, 1, 'ana runs the group, so she can')
})

test('blocking works both ways, and reports keep a copy', async () => {
  const w = await world()
  for (const who of [w.ana, w.ben, w.cy]) await w.post(who, 'x', [w.lunch])
  await w.say(w.ben, w.lunch, 'mean thing')
  const [m] = (await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages
  await w.rpc(w.ana, 'report_person', { p_user: w.ben, p_message: m.id, p_reason: 'mean' })
  await w.rpc(w.ana, 'block_person', { p_user: w.ben, p_on: true })
  for (const [me, them] of [[w.ana, w.ben], [w.ben, w.ana]]) {
    assert.ok(!(await w.rpc(me, 'board')).friends.some((f: any) => f.id === them))
    assert.ok(!(await w.rpc(me, 'my_stuff')).groups[0].members.some((f: any) => f.id === them))
    await assert.rejects(w.rpc(me, 'open_round', { p_target: them }), /can’t guess/)
  }
  assert.equal((await w.rpc(w.ana, 'chat', { p_group: w.lunch })).messages.length, 0)
  assert.deepEqual((await w.rpc(w.ben, 'my_stuff')).blocked, [], 'ben isn’t told')
  await w.rpc(w.ben, 'delete_message', { p_message: m.id })
  assert.equal((await w.db.query<any>('select * from fibi.reports')).rows[0].message_text, 'mean thing')
  await w.rpc(w.ana, 'block_person', { p_user: w.ben, p_on: false })
  assert.equal((await w.rpc(w.ana, 'board')).friends.length, 2)
})

test('removing someone or resetting the link kills the old link', async () => {
  const w = await world()
  const old = await w.code(w.lunch)
  await assert.rejects(w.rpc(w.ben, 'remove_member', { p_group: w.lunch, p_user: w.cy }), /only whoever/)
  await w.rpc(w.ana, 'remove_member', { p_group: w.lunch, p_user: w.cy })
  await assert.rejects(w.rpc(w.cy, 'chat', { p_group: w.lunch }), /not in that group/)
  assert.match((await w.rpc(w.cy, 'join_group', { p_token: old })).message, /link’s dead/)
  const now = await w.code(w.lunch)
  assert.match(now, /^[A-Z2-9]{24}$/); assert.ok(new Set(now).size > 5, now)
  await w.rpc(w.ana, 'reset_link', { p_group: w.lunch })
  assert.equal((await w.rpc(null, 'peek_invite', { p_token: now })).ok, false)
  assert.deepEqual(await w.rpc(null, 'peek_invite', { p_token: await w.code(w.lunch) }), { ok: true, name: 'lunch' })
})

test('deleting an account erases everything and hands over the group', async () => {
  const w = await world()
  for (const who of [w.ana, w.ben]) await w.post(who, 'x', [w.lunch])
  await w.say(w.ana, w.lunch, 'bye')
  await w.rpc(w.ben, 'open_round', { p_target: w.ana }); await w.rpc(w.ben, 'guess', { p_target: w.ana, p_pick: 0 })
  await w.rpc(w.ana, 'delete_my_account')
  for (const t of ['profiles where id', 'answers where user_id', 'night_lines where user_id', 'visits where user_id', 'members where user_id', 'messages where user_id', 'rounds where target']) {
    assert.equal((await w.db.query(`select 1 from fibi.${t} = $1`, [w.ana])).rows.length, 0, t)
  }
  assert.equal((await w.db.query('select 1 from auth.users where id = $1', [w.ana])).rows.length, 0)
  assert.equal((await w.rpc(w.ben, 'my_stuff')).groups.every((g: any) => g.mine), true)
  for (const g of [w.lunch, w.bio]) await w.rpc(w.ben, 'leave_group', { p_group: g })
  for (const who of [w.cy, w.dot]) await w.rpc(who, 'leave_group', { p_group: w.lunch })
  assert.equal((await w.db.query('select 1 from fibi.groups')).rows.length, 0, 'empty groups go away')
})

test('starter codes work once, can be switched off, and only the admin sees them', async () => {
  const w = await world()
  const start = (who: string, p_code: string) => w.rpc(who, 'start_group', { p_code, p_name: 'new' })
  const c = await w.newCode('for eve')
  assert.match(c, /^[A-Z2-9]{16}$/)
  assert.equal((await start(w.eve, c.toLowerCase().match(/.{4}/g)!.join('-'))).ok, true, 'typed with dashes')
  assert.match((await start(w.ben, c)).message, /beat u/)
  const off = await w.newCode()
  await w.rpc(w.boss, 'admin_code_off', { p_code: off, p_off: true })
  assert.equal((await start(w.ben, off)).ok, false)
  for (const [name, args] of Object.entries({ admin_home: {}, admin_new_code: { p_note: '' }, admin_code_off: { p_code: c, p_off: false }, admin_groups_get_code: { p_on: true }, admin_delete_prompt: { p_id: 1 }, admin_order_prompts: { p_ids: [2, 1] },
    admin_save_prompt: { p_id: null, p_text: 'x', p_side_a: 'a', p_side_b: 'b', p_lines: [[], []], p_live: true } })) await assert.rejects(w.rpc(w.ana, name, args), /isn’t for u/, name)
  assert.equal((await w.rpc(w.ana, 'my_stuff')).groups[0].pass_on, null, 'off to start with')
  await w.rpc(w.boss, 'admin_groups_get_code', { p_on: true })
  assert.match((await w.rpc(w.ana, 'my_stuff')).groups[0].pass_on, /^[A-Z2-9]{16}$/)
  assert.equal((await w.rpc(w.ben, 'my_stuff')).groups[0].pass_on, null, 'only for whoever started it')
})

test('guessing codes gets you locked out, by person and by address', async () => {
  const w = await world()
  const good = await w.code(w.lunch)
  for (let i = 0; i < 8; i++) await w.rpc(w.eve, 'start_group', { p_code: `nope${i}`, p_name: 'x' }, '1.1.1.1')
  assert.match((await w.rpc(w.eve, 'join_group', { p_token: good }, '1.1.1.1')).message, /too many/)
  assert.equal((await w.rpc(null, 'peek_invite', { p_token: good }, '1.1.1.1')).ok, true, 'others on that address are fine')
  for (let i = 0; i < 40; i++) await w.rpc(null, 'peek_invite', { p_token: `nope${i}` }, '2.2.2.2')
  assert.match((await w.rpc(null, 'peek_invite', { p_token: good }, '2.2.2.2')).message, /too many/)
})

test('a group starts at 4 and stops at 12', async () => {
  const w = await world()
  const g = (await w.rpc(w.eve, 'start_group', { p_code: await w.newCode(), p_name: 'big' })).group
  const p_token = (await w.rpc(w.eve, 'my_stuff')).groups[0].code
  const started = async () => (await w.rpc(w.eve, 'my_stuff')).groups[0].started
  for (let i = 2; i <= 12; i++) {
    if (i === 4) { assert.equal(await started(), false); await assert.rejects(w.post(w.eve, 'e', [g]), /needs 4/) }
    assert.equal((await w.rpc(await w.person(`p${i}`), 'join_group', { p_token })).ok, true)
    if (i === 4) assert.equal(await started(), true)
  }
  assert.match((await w.rpc(w.ben, 'join_group', { p_token })).message, /full/)
  assert.match((await w.rpc(null, 'peek_invite', { p_token })).message, /full/)
})

test('prompts: a new one every day, drafts never, edits don’t change the past', async () => {
  const w = await world()
  const live = (await w.rpc(w.boss, 'admin_home')).prompts.filter((p: any) => p.live)
  assert.equal(live.length, 7)
  const nextDay = async () => { await w.db.exec('update fibi.prompt_days set day = day - 1000; update fibi.prompt_days set day = day + 999'); return (await w.rpc(w.ana, 'my_stuff')).prompt.text }
  const seen = [(await w.rpc(w.ana, 'my_stuff')).prompt.text]
  for (let i = 0; i < 7; i++) seen.push(await nextDay())
  assert.deepEqual(seen.slice(0, 7), live.map((p: any) => p.text))
  assert.equal(seen[7], seen[0], 'then the oldest comes back')
  await w.rpc(w.boss, 'admin_save_prompt', { p_id: null, p_text: 'Brand new?', p_side_a: 'Yes', p_side_b: 'No', p_lines: [[], []], p_live: true })
  assert.equal(await nextDay(), 'Brand new?')
  assert.equal((await w.rpc(w.ana, 'fibi_lines', { p_side: 1 })).length, 4, 'works without lines')
  const id = (await w.rpc(w.boss, 'admin_home')).prompts.find((p: any) => p.text === 'Brand new?').id
  await w.rpc(w.boss, 'admin_delete_prompt', { p_id: id })
  assert.equal((await w.rpc(w.ana, 'my_stuff')).prompt.text, 'Brand new?')
})

test('the opener is true, and doesn’t spoil anyone you haven’t guessed', async () => {
  const w = await world()
  for (const who of [w.ana, w.ben, w.cy, w.dot]) await w.post(who, `real ${who}`, [w.lunch])
  const opener = async (who: string) => (await w.rpc(who, 'chat', { p_group: w.lunch })).opener
  for (const who of [w.ana, w.cy]) {
    const { lines } = await w.rpc(who, 'open_round', { p_target: w.ben })
    await w.rpc(who, 'guess', { p_target: w.ben, p_pick: 1 - lines.indexOf(`real ${w.ben}`) })
  }
  assert.equal(await opener(w.ana), '2 of u thought ben’s fibi was ben. explain.')
  assert.equal(await opener(w.dot), null)
})

test('night chat: only fibis with a yes, only this group, and you can delete yours', async () => {
  const w = await world()
  for (const who of [w.ana, w.ben, w.cy, w.dot]) await w.post(who, 'my real words', [w.lunch], who === w.dot ? [] : fibi(`line ${who.slice(0, 4)}`, `other ${who.slice(0, 4)}`))
  const night = (who: string) => w.rpc(who, 'night', { p_group: w.lunch })
  assert.deepEqual(await night(w.ana), [], 'not until the day is over')
  await w.db.exec(`delete from fibi.night_runs; update fibi.prompt_days set day = day - 1; alter table fibi.answer_groups drop constraint if exists answer_groups_user_id_day_fkey; update fibi.answers set day = day - 1; update fibi.answer_groups set day = day - 1`)
  const lines = await night(w.ana)
  assert.ok(lines.length >= 6 && lines.length <= 8, `${lines.length}`)
  assert.ok(!lines.some((l: any) => l.name === 'dot' || l.text.includes('my real words')))
  assert.deepEqual(await night(w.ben).then((x: any) => x.map((l: any) => l.id)), lines.map((l: any) => l.id), 'everyone sees the same one')
  const [mine] = lines.filter((l: any) => l.mine); const theirs = lines.find((l: any) => !l.mine)
  await w.rpc(w.ana, 'delete_night_line', { p_line: mine.id }); await w.rpc(w.ana, 'delete_night_line', { p_line: theirs.id })
  assert.equal((await night(w.ana)).length, lines.length - 1)
  await assert.rejects(w.rpc(w.eve, 'night', { p_group: w.lunch }), /not in/)
  assert.deepEqual(await w.rpc(w.ben, 'night', { p_group: w.bio }), [])
})

test('private stats count people and hold no words', async () => {
  const w = await world()
  await w.post(w.ana, 'secret words', [w.lunch]); await w.post(w.ben, 'b', [w.lunch])
  await w.rpc(w.ana, 'open_round', { p_target: w.ben }); await w.rpc(w.ana, 'guess', { p_target: w.ben, p_pick: 0 })
  await w.say(w.ana, w.lunch, 'secret chat')
  const home = await w.rpc(w.boss, 'admin_home')
  assert.deepEqual([home.funnel.answered, home.funnel.finished, home.funnel.chatted], [2, 1, 1])
  assert.doesNotMatch(JSON.stringify(home), /secret|\bana\b|\bben\b/)
  const p = home.prompts.find((x: any) => x.last_day === home.day)
  assert.deepEqual([p.a, p.b, p.messages], [2, 0, 1])
})

test('friends write the fakes: only with a yes, one each, and never after guessing starts', async () => {
  const w = await world()
  const yes = (who: string, on = true) => w.rpc(who, 'save_profile', { p_name: who === w.ben ? 'ben' : 'x', p_design: design, p_fibi_on: true, p_fakes_on: on })
  const board = (who: string) => w.rpc(who, 'board')
  const write = (who: string, p_target: string, p_text: string) => w.rpc(who, 'write_fake', { p_target, p_text })
  await w.post(w.ana, 'ana real', [w.lunch]); await w.post(w.ben, 'ben real', [w.lunch])
  assert.equal((await board(w.ben)).job, null, 'ana hasn’t said yes')
  await assert.rejects(write(w.ben, w.ana, 'x'), /too late/)
  await yes(w.ana)
  assert.equal((await board(w.cy)).job, null, 'cy hasn’t answered')
  const b = await board(w.ben)
  assert.deepEqual(b.job, { id: w.ana, side: 0 })
  assert.doesNotMatch(JSON.stringify(b), /ana real/, 'writing blind')
  for (const who of [w.eve, w.ana]) await assert.rejects(write(who, w.ana, 'x'), /can’t fake/)
  await write(w.ben, w.ana, 'ben being ana')
  await yes(w.cy); await w.post(w.cy, 'cy real', [w.lunch])
  await assert.rejects(write(w.ben, w.cy, 'x'), /one fake/)
  await assert.rejects(write(w.cy, w.ana, 'x'), /too late/)
  const seen = (await board(w.ben)).friends.find((f: any) => f.id === w.ana)
  assert.deepEqual([seen.status, seen.real, seen.fibi, seen.fake_by], ['wrote', 'ana real', 'ben being ana', 'u'])
  await assert.rejects(w.rpc(w.ben, 'open_round', { p_target: w.ana }), /u wrote/)
  assert.equal((await board(w.cy)).friends.find((f: any) => f.id === w.ana).fake_by, null, 'no hint before guessing')
  const { lines } = await w.rpc(w.cy, 'open_round', { p_target: w.ana })
  assert.deepEqual([...lines].sort(), ['ana real', 'ben being ana'])
  const g = await w.rpc(w.cy, 'guess', { p_target: w.ana, p_pick: lines.indexOf('ben being ana') })
  assert.deepEqual([g.correct, g.fake_by], [false, 'ben'])
  assert.equal((await w.rpc(w.cy, 'chat', { p_group: w.lunch })).opener, '1 of u fell for a fake x. explain.')
  // Ana sees who wrote it, can report it and take it down.
  assert.equal((await w.rpc(w.ana, 'my_stuff')).answers[0].fake_by.name, 'ben')
  await w.rpc(w.ana, 'report_person', { p_user: w.ben, p_message: null, p_reason: 'mean' })
  await w.rpc(w.ana, 'delete_fake', { p_day: w.day })
  assert.match((await w.db.query<any>('select * from fibi.reports')).rows[0].message_text, /ben being ana/)
  assert.equal((await w.rpc(w.ana, 'my_stuff')).answers[0].fake, null)
  assert.equal((await board(w.dot)).job, null)
  // Once anyone has opened cy's round, the lines can't change.
  await w.rpc(w.ana, 'open_round', { p_target: w.cy })
  await assert.rejects(write(w.ana, w.cy, 'x'), /too late/)
})

test('switching fakes off, or the writer leaving, takes the fake away', async () => {
  const w = await world()
  await w.rpc(w.ana, 'save_profile', { p_name: 'ana', p_design: design, p_fibi_on: true, p_fakes_on: true })
  for (const who of [w.ana, w.ben, w.cy]) await w.post(who, `real ${who}`, [w.lunch])
  const fake = async () => (await w.rpc(w.ana, 'my_stuff')).answers[0].fake
  await w.rpc(w.ben, 'write_fake', { p_target: w.ana, p_text: 'fake' })
  assert.equal(await fake(), 'fake')
  await w.rpc(w.ben, 'delete_my_account')
  assert.equal(await fake(), null)
  await w.rpc(w.cy, 'write_fake', { p_target: w.ana, p_text: 'two' })
  await w.rpc(w.ana, 'save_profile', { p_name: 'ana', p_design: design, p_fibi_on: true, p_fakes_on: false })
  assert.equal(await fake(), null)
})
