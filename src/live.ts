// Talks to the little server in server/liveClone.ts. The API key stays there; this file never sees it.
import type { Side } from './content'

// Inside the iPhone app there's no server, so it asks the one running on this computer.
// That works in the simulator. On a real iPhone it fails, and fibi stays in demo mode.
const URL = location.protocol === 'capacitor:' ? 'http://localhost:5199/api/clone' : '/api/clone'

export const checkLive = (): Promise<boolean> =>
  fetch(URL).then((r) => r.json()).then((r) => r.live === true).catch(() => false)

/** Asks the AI for a line. Throws an error whose message is safe to show. */
export async function writeLine(ask: { prompt: number; side: Side; past: string[] }): Promise<string> {
  let response: Response
  try {
    response = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ask) })
  } catch {
    throw new Error('fibi’s server isn’t running.')
  }
  const answer = await response.json().catch(() => ({}))
  if (!response.ok || typeof answer.line !== 'string') throw new Error(answer.reason ?? 'Something went wrong.')
  return answer.line
}
