import { Fibi } from '../brand'
import { COLORS, EXTRAS, EYES, type Design } from '../fibi'

/** Pick a color, an eye and an extra. Every button shows your fibi with that one change. */
export function Designer({ design, onChange }: { design: Design; onChange: (d: Design) => void }) {
  const row = <K extends keyof Design>(title: string, part: K, options: [Design[K], string][]) => (
    <div role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className="options">
        {options.map(([id, label]) => (
          <button key={id} aria-label={label} title={label} aria-pressed={design[part] === id} onClick={() => onChange({ ...design, [part]: id })}>
            <Fibi design={{ ...design, [part]: id }} />
          </button>
        ))}
      </div>
    </div>
  )
  const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[]
  return (
    <section className="score designer" aria-labelledby="design-title">
      <h2 id="design-title">Design your fibi</h2>
      <div className="preview"><Fibi design={design} /></div>
      {row('Color', 'color', keys(COLORS).map((c) => [c, c[0].toUpperCase() + c.slice(1)]))}
      {row('Eye', 'eye', keys(EYES).map((e) => [e, EYES[e].label]))}
      {row('Extra', 'extra', keys(EXTRAS).map((x) => [x, EXTRAS[x].label]))}
    </section>
  )
}
