import { useEffect, useState } from 'react'
import { KINDS, drawCard, type Card, type Kind } from '../storyCard'

const onPhone = () => matchMedia('(pointer: coarse)').matches

const describe = (c: Card) => c.kind === 'which' ? `${c.prompt} Which one’s me? A: ${c.a} B: ${c.b}`
  : c.kind === 'turn' ? `${c.prompt} ${c.sides.join(' or ')}?`
  : c.kind === 'score' ? `${c.fooled === undefined ? '' : `My fibi fooled ${c.fooled} of ${c.friends} friends. `}I found ${c.found} of ${c.of} real friends.`
  : 'Meet my fibi. It types like me. It’s not me.'

/** Pick a story card, preview it, swap days, then share it or save it. */
export function ShareCard({ cards: all, today, start = 'which' }: { cards: Card[]; today: number; start?: Kind }) {
  const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => all.some((c) => c.kind === k))
  const [picked, setPicked] = useState(start)
  const kind = kinds.includes(picked) ? picked : kinds[0]
  const cards = all.filter((c) => c.kind === kind)
  const [day, setDay] = useState(today)
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [status, setStatus] = useState('')
  const at = Math.max(0, cards.findIndex((c) => c.day === day))
  const card = cards[at]
  const key = JSON.stringify(card)

  // Drawn ahead of time: phones only open the share menu right after a tap.
  useEffect(() => {
    let url = ''
    let gone = false
    setImage(null)
    setStatus('')
    drawCard(card).then((blob) => {
      if (gone) return
      url = URL.createObjectURL(blob)
      setImage({ file: new File([blob], `fibi-${card.kind}-day-${card.day}.png`, { type: 'image/png' }), url })
    }).catch(() => { if (!gone) setStatus('The card didn’t draw. Switch days and back to try again.') })
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [key])

  const save = () => {
    if (!image) return
    const link = document.createElement('a')
    link.href = image.url
    link.download = image.file.name
    link.click()
    setStatus(onPhone() ? 'If it didn’t save, press and hold the card, then save it to Photos.' : 'Saved as a PNG.')
  }
  const share = async () => {
    if (!image) return
    if (!onPhone() || !navigator.canShare?.({ files: [image.file] })) return save()
    try {
      await navigator.share({ files: [image.file] })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') save() // closing the menu isn't an error
    }
  }

  return (
    <section className="score share" aria-labelledby="share-title">
      <h2 id="share-title">Post it to your story</h2>
      <div className="kinds" role="group" aria-label="Pick a card">
        {kinds.map((k) => <button key={k} className="quiet small" aria-pressed={k === kind} onClick={() => setPicked(k)}>{KINDS[k].label}</button>)}
      </div>
      <p>{KINDS[kind].tip}</p>
      {image
        ? <img className="story" src={image.url} alt={`Story card. ${describe(card)}`} />
        : <div className="story" />}
      {cards.length > 1 && (
        <div className="day-swap" role="group" aria-label="Pick a day">
          <button className="quiet" aria-label="Older day" disabled={at === cards.length - 1} onClick={() => setDay(cards[at + 1].day)}>←</button>
          <span role="status">Day {card.day}</span>
          <button className="quiet" aria-label="Newer day" disabled={at === 0} onClick={() => setDay(cards[at - 1].day)}>→</button>
        </div>
      )}
      <button className="big" onClick={share} disabled={!image}>{onPhone() ? 'Share' : 'Save as PNG'}</button>
      <p className="note" role="status">{status}</p>
    </section>
  )
}
