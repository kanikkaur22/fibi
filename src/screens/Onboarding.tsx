import { GROUP_IDS, SAMPLE, STARTERS } from '../content'
import type { State } from '../game'
import { AnswerForm, GuessRound, Hero } from '../ui'

export function Onboarding({ state, update }: { state: State; update: (fn: (s: State) => State) => void }) {
  if (!state.sampleDone) {
    return (
      <>
        <Hero bigLogo kicker="" title={SAMPLE.prompt}>
          <p>one’s maya, one’s her fibi. tap the real maya.</p>
        </Hero>
        <main>
          <GuessRound
            person={SAMPLE.person} line={SAMPLE.line} sideLabel={SAMPLE.sides[SAMPLE.line.side]} seed="sample" teach
            next="Now make my fibi" onGuess={() => {}} onNext={() => update((s) => ({ ...s, sampleDone: true }))}
          />
        </main>
      </>
    )
  }
  const n = state.starters.length
  const prompt = STARTERS[n]
  return (
    <>
      <Hero kicker={`Feed your fibi · ${n + 1} of ${STARTERS.length}`} title={prompt.text} />
      <main>
        <AnswerForm
          key={n} sides={prompt.sides} button={n + 1 < STARTERS.length ? 'Next' : 'Start day 1'}
          onPost={(side, text) => update((s) => ({ ...s, starters: [...s.starters, { side, text, groups: GROUP_IDS }] }))}
        />
        <p className="note spaced">Your fibi copies how you type. Each of your groups gets its own.</p>
      </main>
    </>
  )
}
