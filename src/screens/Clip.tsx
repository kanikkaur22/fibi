import { Icon } from '../brand'
import { useClip } from '../clips'
import { MAX_SECONDS, type Recorder } from '../recorder'

/** The strip on the Play screen: starts a recording, then shows your camera and a stop button. */
export function RecordStrip({ rec, onStart }: { rec: Recorder; onStart: () => void }) {
  const { status, seconds, error } = rec
  return (
    <div className="record">
      {status === 'off' ? (
        <button className="quiet record-start" onClick={onStart}><Icon name="video" />Record yourself playing</button>
      ) : (
        <div className="recording">
          <video ref={rec.video} muted playsInline aria-label="Your camera" />
          <p role="status">{status === 'starting' ? 'Starting camera…' : status === 'saving' ? 'Saving…' : 'Recording'}</p>
          {status === 'on' && <span className="clock">{seconds}s / {MAX_SECONDS}s</span>}
          {status !== 'saving' && <button className="quiet small" onClick={rec.stop}>{status === 'on' ? 'Stop' : 'Cancel'}</button>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function ClipVideo({ id }: { id: string }) {
  const clip = useClip(id)
  if (clip === 'loading') return <div className="clip" />
  if (clip === 'missing') return <p>This clip isn’t on this device anymore.</p>
  return <video className="clip" src={clip.url} controls playsInline preload="metadata" aria-label="Reaction clip" />
}

/** On Results: watch it back, then post, save or delete. */
export function ClipCard({ id, day, group, onPost, onDelete }: { id: string; day: number; group: string; onPost: () => void; onDelete: () => void }) {
  const clip = useClip(id)
  const save = async () => {
    if (typeof clip === 'string') return
    const type = clip.blob.type || 'video/mp4'
    const file = new File([clip.blob], `fibi-day-${day}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {}) // closing the share sheet isn't an error
      return
    }
    const link = document.createElement('a')
    link.href = clip.url
    link.download = file.name
    link.click()
  }
  return (
    <section className="score">
      <h2>You, playing</h2>
      <ClipVideo id={id} />
      <p className="note">Only you can see this until you post it.</p>
      <button className="big" onClick={onPost} disabled={typeof clip === 'string'}>Post to {group}</button>
      <div className="row">
        <button className="quiet" onClick={save} disabled={typeof clip === 'string'}>Save or share</button>
        <button className="quiet" onClick={onDelete}>Delete</button>
      </div>
    </section>
  )
}
