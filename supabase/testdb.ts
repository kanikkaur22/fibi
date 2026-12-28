// A tiny throwaway copy of the database for testing. Nothing here touches the real one.
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

let ready: Promise<File | Blob> | undefined

export async function testDb() {
  // Setting up is the slow part, so do it once and hand each test a copy.
  const db = new PGlite({ loadDataDir: await (ready ??= build()) })
  return tools(db)
}

async function build() {
  const db = new PGlite()
  // The parts of Supabase that setup.sql expects to find.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  const setup = readFileSync(new URL('./setup.sql', import.meta.url), 'utf8')
  await db.exec(setup)
  await db.exec(setup) // running it twice has to be safe
  const copy = await db.dumpDataDir('none')
  await db.close()
  return copy
}

function tools(db: PGlite) {
  /** Calls a function the way the app does: signed in as `user`, or signed out with null. */
  const rpc = (user: string | null, name: string, args: Record<string, unknown> = {}, ip = '') => db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user ?? ''])
    await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'x-forwarded-for': ip })])
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`)
    const keys = Object.keys(args)
    if (![name, ...keys].every((k) => /^[a-z_]+$/.test(k))) throw new Error('bad name')
    const values = keys.map((k) => (args[k] && typeof args[k] === 'object' && !Array.isArray(args[k]) || k === 'p_fibi' || k === 'p_lines' ? JSON.stringify(args[k]) : args[k]))
    const { rows } = await tx.query<{ out: any }>(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as out`, values)
    return rows[0]?.out
  })
  const addUser = async (email: string | null, password = '') =>
    (await db.query<{ id: string }>('insert into auth.users (email, password) values ($1, $2) returning id', [email, password])).rows[0].id
  return { db, rpc, addUser }
}
