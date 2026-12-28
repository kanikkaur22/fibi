import { useState } from 'react'
import { api } from './api'
import type { Run } from './Groups'

const REASONS = ['Mean or bullying', 'Sexual', 'Someone could get hurt', 'Pretending to be someone', 'Something else']

/** Sends a report with a copy of the message, then offers to block. */
export function ReportForm({ person, message, run, onDone }: { person: { id: string; name: string }; message: string | null; run: Run; onDone: () => void }) {
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <div className="report" role="status">
        <p><b>Report sent.</b> {person.name} won’t be told. If you feel unsafe, tell an adult you trust right now.</p>
        <div className="row wrap">
          <button className="quiet small" onClick={() => { void run(() => api.block(person.id, true)); onDone() }}>Block {person.name}</button>
          <button className="quiet small" onClick={onDone}>Done</button>
        </div>
      </div>
    )
  }
  return (
    <div className="report" role="group" aria-label={`Report ${person.name}`}>
      <p><b>What’s wrong?</b></p>
      {REASONS.map((r) => <button key={r} className="quiet small" onClick={async () => { if (await run(() => api.report(person.id, message, r))) setSent(true) }}>{r}</button>)}
      <button className="plain" onClick={onDone}>Never mind</button>
    </div>
  )
}
