# fibi

**A daily party game for friend groups. Can you tell who's real?**

Everyone answers the same prompt. A friend secretly writes a fake version of you, and the group has 12 seconds to guess which one is really you. If nobody writes one, your fibi (a little eye you design yourself) fills in with a ready-made line.

**Play it: https://kanikkaur22.github.io/fibi/** Anyone can try a sample round. Groups are invite only.

- A new prompt every day, with scores and "real friend" badges
- Group chats with photos, stickers, replies and reactions
- Design your own fibi, and make story cards to share
- Ages 13 and up, with report, block and delete my account

Made with React, TypeScript and Supabase.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. In a terminal:

```bash
git clone https://github.com/kanikkaur22/fibi.git
cd fibi
npm install      # first time only
npm run dev
```

Open http://localhost:5199. Press Ctrl+C in the terminal to stop.

## Online

fibi lives at https://kanikkaur22.github.io/fibi/. After changing anything, save it with `git commit`, then run `./publish.sh`. It tests everything, puts the website on the `gh-pages` branch and the project on `main`.

Making your own copy? Use your own Supabase project in `src/online/config.ts` and your own address in `publish.sh`.

## The iPhone app

fibi is also a real iPhone app, in the `ios` folder. It holds its own copy of the game, so after changing anything run:

```bash
npm run iphone
```

Then open the project with `npx cap open ios` and press the play button in Xcode.
In the simulator, live mode works while `npm run dev` is running. On a real iPhone, fibi stays in demo mode until it has an online server.

Photos and clips stay on your own device. Nobody else can see them in this version.

## Real accounts (Supabase, free)

1. Make a Supabase project. Never share or save its secret key or database password here.
2. Paste all of `supabase/setup.sql` into the SQL Editor and press Run. It's safe to run again after an update.
3. In Authentication, find the sign-in settings. Turn **on** anonymous sign-ins (that's joining with just a name) and turn **off** "Confirm email". It has to stay off: people use usernames, and no emails are ever sent.
4. Put the **publishable** key in `src/online/config.ts`, next to the Project URL, then run `./publish.sh`.

fibi is invite only: people need a friend's link to join, or a starter code to start a group.

### Your private page

Your tools are in **Me**, under **Run fibi**. Only the owner sees them. To become the owner the first time, open fibi's address with `#admin` on the end, make an account, and paste the line it shows into the SQL Editor. The tools are starter codes, prompts, and where people quit.

Reports land in the `fibi.reports` table. In the Table Editor, switch the schema from `public` to `fibi` to read them. Someone has to check it.
Free projects pause after about a week with nobody playing. Open the Supabase dashboard to wake it up.

`npm test` checks the privacy rules. `npm run pretend` runs real accounts against a throwaway database on this computer.

## Live fibi (optional)

Real AI writes your fibi's lines. It needs an Anthropic API key, which costs money to use.

1. Copy `.env.example` to `.env`.
2. Paste the key after `ANTHROPIC_API_KEY=` and save. Never put it anywhere else.
3. Run `npm run dev`. The Me screen now says "Live fibi".

Your past answers for a group are sent to Anthropic to write that group's line. If the AI fails, fibi (demo mode) writes it and the app tells you why.
It stops at 100 AI lines a day (`DAILY_MAX` in `server/liveClone.ts`), and only this computer can use it.

## Where things are

| File | What it does |
|---|---|
| `src/content.ts` | Prompts, friends, fibi lines, chat messages. Edit this first. |
| `src/game.ts` | The rules: groups, guessing, saving, results |
| `src/clone.ts` | fibi (demo mode), which works offline |
| `src/brand.tsx` | The logo, eye faces and icons |
| `src/photo.ts` | Shrinks photos before they're saved |
| `src/storyCard.ts` | Draws the story images |
| `src/fibi.ts` | Every color, eye and extra a fibi can have, plus your friends' designs |
| `src/timer.ts` | The guess timer. Change `GUESS_SECONDS` to make it longer or shorter |
| `src/recorder.ts` | Records your camera with the game drawn over it |
| `src/clips.ts` | Stores recorded clips |
| `src/screens/` | One file per screen |
| `src/styles.css` | All the looks. Colors are at the top. |
| `src/online/` | Real accounts: joining, groups, rounds, chat, safety, your private page |
| `FIBI-INSTRUCTIONS.md` | What the AI is told, before and after |
| `supabase/setup.sql` | The database and its privacy rules |
| `src/live.ts` | Asks the server for an AI line |
| `server/liveClone.ts` | The optional live fibi |
