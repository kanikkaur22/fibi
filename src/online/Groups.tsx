import { useState } from 'react'
import { Fibi } from '../brand'
import { api, type Group } from './api'
import { inviteLink } from './config'
import { StartGroup, tokenIn, Field } from './Front'
import { ReportForm } from './Safety'

export type Run = (work: () => Promise<unknown>) => Promise<boolean>
const MIN_PEOPLE = 4
const MAX_PEOPLE = 12

export function CopyLink({ group, big }: { group: Group; big?: boolean }) {
  const [state, setState] = useState<'copied' | 'show' | null>(null)
  const link = inviteLink(group.code)
  if (!link) return <p className="note">links work once fibi is online.</p>
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setState('copied') } catch { setState('show') }
  }
  return (
    <>
      <button className={big ? 'big' : 'quiet'} onClick={() => void copy()}>{state === 'copied' ? 'copied. now send it' : 'copy link'}</button>
      {state === 'show' && <p className="link-text">{link}</p>}
    </>
  )
}

export const needed = (g: Group) => Math.max(0, MIN_PEOPLE - g.size)
export function Waiting({ group }: { group: Group }) {
  const n = needed(group)
  return (
    <section className="score">
      <h2>{n} more {n === 1 ? 'person' : 'people'} and it starts</h2>
      {group.members.length > 0 && <ul className="people">{group.members.map((p) => <li key={p.id}><Fibi design={p.design} />{p.name}</li>)}</ul>}
      <CopyLink group={group} big />
    </section>
  )
}

/** For people already in: open another link, or start another group with a code. */
export function AddGroup({ run }: { run: Run }) {
  const [link, setLink] = useState('')
  return (
    <>
      <form className="score" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.joinGroup(tokenIn(link)))) setLink('') }}>
        <h2>got a friend’s link?</h2>
        <Field label="paste it" autoComplete="off" autoCapitalize="none" spellCheck={false} value={link} onChange={setLink} />
        <button className="big" disabled={!link.trim()}>join</button>
      </form>
      <section className="score">
        <h2>got a code? start a group</h2>
        <StartGroup onStart={async (code, name) => {
          try { await api.startGroup(code, name) } catch (e) { return (e as Error).message }
          await run(async () => {})
          return undefined
        }} />
      </section>
    </>
  )
}

export function GroupCard({ group, run }: { group: Group; run: Run }) {
  const [open, setOpen] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)
  const [sure, setSure] = useState<'leave' | 'reset' | null>(null)
  return (
    <section className="score">
      <h2>{group.name}</h2>
      <p className="note">{group.size} of {MAX_PEOPLE} people{group.started ? '' : ` · ${needed(group)} more and it starts`}</p>
      {group.size < MAX_PEOPLE && <CopyLink group={group} />}
      <ul className="member-list">
        {group.members.map((p) => (
          <li key={p.id}>
            <Fibi design={p.design} /><span>{p.name}</span>
            <button className="quiet small" aria-expanded={open === p.id} aria-label={`Options for ${p.name}`} onClick={() => { setOpen(open === p.id ? null : p.id); setReporting(false) }}>{open === p.id ? 'close' : 'more'}</button>
            {open === p.id && (reporting
              ? <ReportForm person={p} message={null} run={run} onDone={() => setOpen(null)} />
              : (
                <div className="row wrap">
                  <button className="quiet small" onClick={() => setReporting(true)}>report</button>
                  <button className="quiet small" onClick={() => void run(() => api.block(p.id, true))}>block</button>
                  {group.mine && <button className="quiet small" onClick={() => void run(() => api.removeMember(group.id, p.id))}>remove from group</button>}
                </div>
              ))}
          </li>
        ))}
      </ul>
      {group.pass_on && <p className="note">pass this on so a friend can start a group: <b className="code">{spaced(group.pass_on)}</b></p>}
      {sure ? (
        <div className="stack">
          <p>{sure === 'reset' ? 'the old link stops working right away.' : 'u’ll need a new invite to come back.'}</p>
          <div className="row wrap">
            <button className="quiet small" onClick={() => { void run(() => (sure === 'reset' ? api.resetLink(group.id) : api.leaveGroup(group.id))); setSure(null) }}>{sure === 'reset' ? 'yes, new link' : 'yes, leave'}</button>
            <button className="quiet small" onClick={() => setSure(null)}>never mind</button>
          </div>
        </div>
      ) : (
        <div className="row wrap">
          {group.mine && <button className="plain" onClick={() => setSure('reset')}>reset link</button>}
          <button className="plain" onClick={() => setSure('leave')}>leave group</button>
        </div>
      )}
    </section>
  )
}

export const spaced = (code: string) => code.match(/.{1,4}/g)!.join('-')
