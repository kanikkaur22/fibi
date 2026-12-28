// Browsers keep an old copy of the site for a while. This swaps in the new version by itself:
// right after opening, and after you've been away for a bit. Never while something is typed.
const AWAY = 5 * 60_000
const TRIED = 'fibi-updated-to'
const SCRIPT = /assets\/index-[\w-]+\.js/

const typing = () => [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=checkbox]), textarea')].some((el) => el.value.trim())

async function check() {
  const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.match(SCRIPT)?.[0]
  if (!mine) return
  // 'reload' skips the saved copy and replaces it, so the page that loads next is the new one.
  const page = await fetch(location.pathname, { cache: 'reload' })
  const latest = page.ok ? (await page.text()).match(SCRIPT)?.[0] : undefined
  // Tries each version once, so a slow server can't cause a reload loop.
  if (!latest || latest === mine || sessionStorage.getItem(TRIED) === latest || typing()) return
  sessionStorage.setItem(TRIED, latest)
  location.reload()
}

export function keepUpToDate() {
  const go = () => void check().catch(() => {}) // offline: stay on this version
  let left = 0
  const leave = () => { left ||= Date.now() }
  const back = () => { if (left && Date.now() - left > AWAY) go(); left = 0 }
  addEventListener('blur', leave)
  addEventListener('focus', back)
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()))
  go()
}
