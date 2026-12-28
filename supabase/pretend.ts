// A pretend Supabase for trying real accounts on this computer: npm run pretend
// Everything lives in memory and is gone when you stop it.
import { createServer } from 'node:http'
import { createServer as createVite } from 'vite'
import { testDb } from './testdb.ts'

const PORT = 5299
const { db, rpc, addUser } = await testDb()
const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url')
const session = (id: string, email: string | null) => {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const user = { id, email, is_anonymous: !email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
  return { access_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated', is_anonymous: !email })}.pretend`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: id, user }
}

createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version')
  res.setHeader('Access-Control-Allow-Methods', '*')
  const reply = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body ?? null)) }
  if (req.method === 'OPTIONS') return reply(200, {})
  try {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = raw ? JSON.parse(raw) : {}
    const url = new URL(req.url!, 'http://x')
    if (url.pathname === '/auth/v1/signup') {
      if (!body.email) return reply(200, session(await addUser(null), null))
      if ((await db.query('select 1 from auth.users where email = $1', [body.email])).rows.length) return reply(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' })
      return reply(200, session(await addUser(body.email, body.password), body.email))
    }
    if (url.pathname === '/auth/v1/token') {
      const { rows } = await db.query<{ id: string; email: string | null }>(body.refresh_token ? 'select id, email from auth.users where id = $1' : 'select id, email from auth.users where email = $1 and password = $2', body.refresh_token ? [body.refresh_token] : [body.email, body.password])
      return rows[0] ? reply(200, session(rows[0].id, rows[0].email)) : reply(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
    }
    const token = req.headers.authorization?.split('.')[1]
    const user = token ? JSON.parse(Buffer.from(token, 'base64url').toString()).sub : null
    if (url.pathname === '/auth/v1/user') {
      if (body.email && (await db.query('select 1 from auth.users where email = $1 and id <> $2', [body.email, user])).rows.length) return reply(422, { code: 422, error_code: 'email_exists', msg: 'exists' })
      const { rows } = await db.query<{ id: string; email: string | null }>('update auth.users set email = coalesce($2, email), password = coalesce($3, password) where id = $1 returning id, email', [user, body.email ?? null, body.password ?? null])
      return reply(200, session(rows[0].id, rows[0].email).user)
    }
    if (url.pathname === '/pretend/sql') { // lets a test skip ahead a day or make someone the admin
      const { rows } = await db.query(body.sql)
      return reply(200, rows)
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      return reply(200, await rpc(user, url.pathname.split('/').pop()!, body))
    }
    reply(200, {})
  } catch (e) {
    const { code, message } = e as { code?: string; message: string }
    if (code !== 'P0001') console.warn('[pretend]', req.url, message)
    reply(400, { code, message })
  }
}).listen(PORT, '127.0.0.1')

process.env.VITE_TEST_SUPABASE_URL = `http://127.0.0.1:${PORT}`
process.env.VITE_TEST_SUPABASE_KEY = 'sb_publishable_pretend'
const vite = await createVite({ server: { port: 5198 } })
await vite.listen()
console.log('Real accounts, pretend database: http://localhost:5198')
