import { useCallback, useRef, useState } from 'react'
import { RINGS } from './brand'
import type { GroupId, PersonId } from './content'
import { saveClip } from './clips'
import { FONT, drawLogo, wrap } from './draw'
import { emoteSrc, type EmoteId } from './emotes'
import { newId } from './game'

// iPhones can't record their own screen from a web app, so we draw the clip ourselves:
// your camera fills the frame and the round you're playing is drawn over the bottom.

export const MAX_SECONDS = 90
const W = 720
const H = 1280
const FORMATS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']

export type Scene = {
  prompt: string
  caption: string
  answers: { text: string; tag: string; real: boolean }[]
  revealed: boolean
}
type Flying = { image: HTMLImageElement; x: number; born: number }

export function useRecorder(onClip: (clip: { id: string; group: GroupId; day: number }) => void) {
  const [status, setStatus] = useState<'off' | 'starting' | 'on' | 'saving'>('off')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const scene = useRef<Scene | null>(null)
  const flying = useRef<Flying[]>([])
  const endSession = useRef<(() => void) | null>(null)
  const deliver = useRef(onClip)
  deliver.current = onClip

  const stop = useCallback(() => endSession.current?.(), [])

  const start = async (group: GroupId, day: number) => {
    if (endSession.current) return
    setError('')
    setSeconds(0)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Browsers only allow the camera on secure (https) pages. It works on your laptop now, and on phones once fibi is online.')
      return
    }

    let cancelled = false
    endSession.current = () => { cancelled = true; endSession.current = null; setStatus('off') }
    setStatus('starting')
    let camera: MediaStream
    try {
      camera = await openCamera()
    } catch (e) {
      if (!cancelled) { endSession.current = null; setStatus('off'); setError(explain(e)) }
      return
    }
    const closeCamera = () => camera.getTracks().forEach((t) => t.stop())
    if (cancelled || !video.current) return closeCamera()

    const preview = video.current
    preview.srcObject = camera
    await preview.play().catch(() => {})
    if (cancelled) return closeCamera()

    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    let frame = 0
    const draw = () => {
      drawFrame(ctx, preview, scene.current, flying.current)
      frame = requestAnimationFrame(draw)
    }
    draw()

    const picture = canvas.captureStream(30)
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f))
    const recorder = new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...camera.getAudioTracks()]), { mimeType, videoBitsPerSecond: 2_200_000 })
    const parts: Blob[] = []
    const began = Date.now()
    const clock = setInterval(() => {
      const passed = Math.floor((Date.now() - began) / 1000)
      setSeconds(passed)
      if (passed >= MAX_SECONDS) stop()
    }, 250)
    // Leaving the app always switches the camera off.
    const onHide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', onHide)
    camera.getVideoTracks()[0].onended = stop

    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    recorder.onstop = async () => {
      const id = newId()
      try {
        await saveClip(id, new Blob(parts, { type: (recorder.mimeType || 'video/mp4').split(';')[0] }))
        deliver.current({ id, group, day })
      } catch {
        setError('That clip couldn’t be saved. This browser may be out of space.')
      }
      setStatus('off')
    }
    endSession.current = () => {
      endSession.current = null
      setStatus('saving')
      clearInterval(clock)
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onHide)
      if (recorder.state !== 'inactive') recorder.stop()
      closeCamera()
      preview.srcObject = null
      flying.current = []
    }
    recorder.start(1000)
    setStatus('on')
  }

  const throwEmoji = (emoji: EmoteId, who: PersonId) => {
    if (status !== 'on') return
    const image = new Image()
    image.src = emoteSrc(emoji, RINGS[who])
    flying.current.push({ image, x: 0.2 + Math.random() * 0.6, born: performance.now() })
  }

  return { status, seconds, error, video, scene, start, stop, throwEmoji }
}
export type Recorder = ReturnType<typeof useRecorder>

async function openCamera() {
  const picture = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
  try {
    return await navigator.mediaDevices.getUserMedia({ video: picture, audio: { echoCancellation: true } })
  } catch (e) {
    // No microphone on this device: a silent clip is still fun.
    if ((e as Error).name === 'NotFoundError') return navigator.mediaDevices.getUserMedia({ video: picture })
    throw e
  }
}

function explain(e: unknown) {
  const name = (e as Error).name
  if (name === 'NotAllowedError') return 'The camera is blocked. Allow camera and microphone for this page, then try again.'
  if (name === 'NotFoundError') return 'No camera found on this device.'
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.'
  return 'The camera didn’t start. Try again.'
}

function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, scene: Scene | null, flying: Flying[]) {
  ctx.fillStyle = '#13231c'
  ctx.fillRect(0, 0, W, H)
  if (video.videoWidth) {
    const scale = Math.max(W / video.videoWidth, H / video.videoHeight)
    const w = video.videoWidth * scale
    const h = video.videoHeight * scale
    ctx.save()
    ctx.translate(W, 0)
    ctx.scale(-1, 1) // mirrored, like a selfie
    ctx.drawImage(video, (W - w) / 2, (H - h) / 2, w, h)
    ctx.restore()
  }
  shade(ctx, 0, 190, 0.75, 0)
  drawLogo(ctx, 36, 40, 0.3)
  if (scene) drawRound(ctx, scene)

  const now = performance.now()
  for (const f of flying) {
    const t = (now - f.born) / 1600
    if (t > 1 || !f.image.complete || !f.image.naturalWidth) continue
    ctx.globalAlpha = 1 - t * t
    const size = 120 + t * 60
    ctx.drawImage(f.image, f.x * W + Math.sin(t * 8) * 24 - size / 2, 740 - t * 600, size, size)
  }
  ctx.globalAlpha = 1
}

function drawRound(ctx: CanvasRenderingContext2D, scene: Scene) {
  const left = 36
  const width = W - left * 2
  const pad = 26
  const prompt = wrap(ctx, scene.prompt, width, `800 50px ${FONT}`)
  const answers = scene.answers.map((a) => ({ ...a, lines: wrap(ctx, a.text, width - pad * 2, `600 31px ${FONT}`) }))
  const tagHeight = scene.revealed ? 40 : 0
  const heights = answers.map((a) => a.lines.length * 39 + pad * 2 + tagHeight)
  const total = prompt.length * 52 + 58 + heights.reduce((sum, h) => sum + h + 16, 0)
  let y = H - 44 - total
  shade(ctx, y - 160, H, 0, 0.94)

  ctx.textBaseline = 'top'
  ctx.fillStyle = '#c8ff5a'
  ctx.font = `800 50px ${FONT}`
  for (const line of prompt) { ctx.fillText(line, left, y); y += 52 }
  ctx.fillStyle = '#fff'
  ctx.font = `600 30px ${FONT}`
  ctx.fillText(scene.caption, left, y + 6)
  y += 58

  answers.forEach((a, i) => {
    const lit = scene.revealed && a.real
    ctx.beginPath()
    ctx.roundRect(left, y, width, heights[i], [34, 34, 34, 8])
    ctx.fillStyle = lit ? '#c8ff5a' : '#1f362b'
    ctx.fill()
    let ty = y + pad
    ctx.fillStyle = lit ? '#13231c' : scene.revealed ? '#c8ff5a' : '#fff'
    if (scene.revealed) {
      ctx.font = `800 25px ${FONT}`
      ctx.fillText(a.tag, left + pad, ty - 4)
      ty += tagHeight
    }
    ctx.fillStyle = lit ? '#13231c' : '#fff'
    ctx.font = `600 31px ${FONT}`
    for (const line of a.lines) { ctx.fillText(line, left + pad, ty); ty += 39 }
    y += heights[i] + 16
  })
}

function shade(ctx: CanvasRenderingContext2D, top: number, bottom: number, from: number, to: number) {
  const fade = ctx.createLinearGradient(0, top, 0, bottom)
  fade.addColorStop(0, `rgba(19,35,28,${from})`)
  fade.addColorStop(to > from ? 0.35 : 1, `rgba(19,35,28,${to})`)
  ctx.fillStyle = fade
  ctx.fillRect(0, top, W, bottom - top)
}
