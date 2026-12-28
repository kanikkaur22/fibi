import { useEffect, useState } from 'react'

// Clips are too big for localStorage, so they live in IndexedDB. The saved game only keeps their ids.
const STORE = 'clips'

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('fibi', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE)
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const db = opening.result
      const tx = db.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

export const saveClip = (id: string, clip: Blob) => withStore('readwrite', (s) => s.put(clip, id))

/** Deletes every clip the game no longer points to: discarded, replaced, deleted from chat, or reset. */
export async function pruneClips(keep: string[]) {
  const ids = await withStore('readonly', (s) => s.getAllKeys())
  for (const id of ids) if (!keep.includes(String(id))) await withStore('readwrite', (s) => s.delete(id))
}

export function useClip(id: string) {
  const [clip, setClip] = useState<{ blob: Blob; url: string } | 'loading' | 'missing'>('loading')
  useEffect(() => {
    let url = ''
    let gone = false
    withStore<Blob | undefined>('readonly', (s) => s.get(id)).then((blob) => {
      if (gone) return
      if (!blob) return setClip('missing')
      url = URL.createObjectURL(blob)
      setClip({ blob, url })
    }).catch(() => { if (!gone) setClip('missing') })
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [id])
  return clip
}
