// The two values from Supabase's Connect button. Both are meant to be public.
// Never put the secret key or the database password in this project.
const SETTINGS = {
  url: 'https://yjdzfynzohnwukmdeghi.supabase.co',
  publishableKey: 'sb_publishable_koJMsLbqWRB_DpiA_q5MVQ_BuHXllVw',
}

export const URL = import.meta.env.VITE_TEST_SUPABASE_URL ?? SETTINGS.url
export const KEY = import.meta.env.VITE_TEST_SUPABASE_KEY ?? SETTINGS.publishableKey
if (KEY.startsWith('sb_secret_')) throw new Error('That’s the secret key. Use the publishable one.')

/** Where fibi lives online, like https://name.github.io/fibi/. The iPhone app needs it to make invite links. */
export const SITE = import.meta.env.VITE_TEST_SUPABASE_URL ? '' : 'https://kanikkaur22.github.io/fibi/'

/** False until Supabase is set up. Then fibi is just the demo. */
export const ONLINE = !!URL && !!KEY

/** The secret part goes after a #, which browsers never send anywhere, so it stays out of logs and link previews. */
export const inviteLink = (code: string) => {
  const home = SITE || (location.protocol.startsWith('http') ? location.origin + location.pathname : '')
  return home && `${home}#join=${code}`
}
