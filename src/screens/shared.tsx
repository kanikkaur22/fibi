import { GROUPS, type GroupId } from '../content'
import { openGroups, type State } from '../game'
import { Hero } from '../ui'

export function GroupTabs({ state, pick }: { state: State; pick: (g: GroupId) => void }) {
  return (
    <div className="group-tabs" role="group" aria-label="Group">
      {openGroups.map((g) => <button key={g} aria-pressed={state.group === g} onClick={() => pick(g)}>{GROUPS[g].name}</button>)}
    </div>
  )
}

export function Locked({ title, text, button, onClick }: { title: string; text: string; button: string; onClick: () => void }) {
  return (
    <>
      <Hero kicker="Locked" title={title} />
      <main className="stack"><p>{text}</p><button className="big" onClick={onClick}>{button}</button></main>
    </>
  )
}

export const AiFailed = ({ reason }: { reason: string }) => (
  <p className="ai-failed" role="status"><b>The AI didn’t work this time.</b> {reason} fibi (demo mode) wrote your line instead.</p>
)
