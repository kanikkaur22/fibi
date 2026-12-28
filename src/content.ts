// Everything the fake friends say lives here. Edit freely: keep lines to 100 characters or fewer.

export type PersonId = 'maya' | 'dev' | 'priya' | 'leo' | 'sam'
export type GroupId = 'lunch' | 'bio'
export type Side = 0 | 1

export const MAX_CHARS = 100
export const MIN_GROUP_SIZE = 4 // people, counting you

export const PEOPLE: Record<PersonId, { name: string }> = {
  maya: { name: 'Maya' },
  dev: { name: 'Dev' },
  priya: { name: 'Priya' },
  leo: { name: 'Leo' },
  sam: { name: 'Sam' },
}

export const GROUPS: Record<GroupId, { name: string; members: PersonId[] }> = {
  lunch: { name: 'lunch table', members: ['maya', 'dev', 'priya', 'leo'] },
  bio: { name: 'bio survivors', members: ['leo', 'priya', 'sam'] },
}
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[]

export type Line = { side: Side; real: string; clone: string }

export type Prompt = {
  text: string
  sides: [string, string]
  friends: Record<PersonId, Line>
  /** Raw material for fibi (demo mode): four takes per side, short to long. */
  practice: [string[], string[]]
}

export const PROMPTS: Prompt[] = [
  {
    text: '“I didn’t study at all,” then they get a 96.',
    sides: ['Liar', 'Genius'],
    friends: {
      maya: { side: 0, real: 'quizlet said active 4 min ago at 1am. liar. i have the screenshot', clone: 'found color coded flashcards in their bag. color coded. liar and i’m unwell' },
      dev: { side: 1, real: 'skill issue', clone: 'natural talent bro' },
      priya: { side: 0, real: 'They studied. They know they studied. Verdict: liar.', clone: 'Liar. A 96 is evidence, and the evidence has spoken.' },
      leo: { side: 1, real: 'genius. wait no i sat next to them they had a whole binder. ok still genius', clone: 'genius, but then again maybe they studied a little, so it’s hard to say for sure' },
      sam: { side: 0, real: 'they said this TO MY FACE while i was holding a 71', clone: 'as someone who studied ALL NIGHT this is a personal attack on ME' },
    },
    practice: [
      ['Big liar energy.', 'They studied and they know it.', 'Nobody gets a 96 by accident. Check their search history.', 'They studied for a week and only said that so the rest of us would feel bad about it.'],
      ['Just built smart.', 'Some brains come preloaded.', 'They listened in class once and it stuck. Annoying but real.', 'I know someone who does this every single time and at this point I just have to respect it.'],
    ],
  },
  {
    text: 'You borrowed a hoodie six months ago.',
    sides: ['Mine now', 'Still theirs'],
    friends: {
      maya: { side: 0, real: 'it’s in 40 of my photos. it has a life here now. i made an album', clone: 'i have literal proof they said keep it on march 3rd. it’s mine, bestie!' },
      dev: { side: 0, real: 'what hoodie', clone: 'finders keepers lol' },
      priya: { side: 1, real: 'Theirs. Borrowing has a definition. I looked it up.', clone: 'Still theirs. Time does not transfer ownership. Return it washed.' },
      leo: { side: 1, real: 'theirs but like did they even notice? ok mine. no. theirs. i’ll wash it', clone: 'theirs i guess. although six months is long. no yeah theirs. wait is it' },
      sam: { side: 1, real: 'whoever has my grey one this is about YOU', clone: 'It’s STILL theirs and honestly this situation is SO unfair to them.' },
    },
    practice: [
      ['It lives here now.', 'Six months makes it family.', 'If they wanted it back they would have said something by now.', 'It smells like my house and it knows my schedule, so giving it back would be cruel.'],
      ['Give it back.', 'Borrowed still means borrowed.', 'It was never mine, I was just taking really good care of it.', 'I would want mine back too, so I am returning it right after I wear it one more time.'],
    ],
  },
  {
    text: 'Muting the group chat.',
    sides: ['Self-care', 'Betrayal'],
    friends: {
      maya: { side: 1, real: 'i can tell who muted us. i have a list. there are three names', clone: 'betrayal and i will be bringing it up at your wedding. with slides' },
      dev: { side: 0, real: 'already muted', clone: 'muted since birth' },
      priya: { side: 0, real: 'Self-care. 214 messages about a sandwich. I rest my case.', clone: 'Self-care. Boundaries are important, and everyone deserves a little peace.' },
      leo: { side: 0, real: 'self care but i always unmute bc what if its about me. so neither. no self care', clone: 'self care!! unless it’s your best friends, then it’s betrayal, but also self care?' },
      sam: { side: 1, real: 'so THAT’S why nobody answered about my birthday', clone: 'you muted ME?? after i sent you my whole playlist??' },
    },
    practice: [
      ['My phone needs rest.', 'I mute with love, okay.', 'Ninety messages in an hour is a hostage situation.', 'I still read everything eventually, I just do it at a time when my phone is not on fire.'],
      ['Cold behavior.', 'We noticed, by the way.', 'You left us talking to nobody and we had good stuff too.', 'The one time something important happens you will miss it and we will all act normal.'],
    ],
  },
  {
    text: 'Asking for “just a bite.”',
    sides: ['Request', 'Robbery'],
    friends: {
      maya: { side: 1, real: '“just a bite” and half my burrito was gone. there were witnesses', clone: 'robbery. i’ve documented every stolen fry since september. the numbers are bad' },
      dev: { side: 0, real: 'you snooze', clone: 'It’s just food, relax.' },
      priya: { side: 1, real: 'Robbery. A bite has a legal size and that was not it.', clone: 'Robbery. You had every chance to order your own.' },
      leo: { side: 0, real: 'request. unless its the last bite. or the first bite. ok only middle bites', clone: 'request, i mean sharing is nice, but then again it’s your food, so maybe not' },
      sam: { side: 1, real: 'i ordered that because i was SAD and you took the good part', clone: 'why is it ALWAYS my fries. why is it never YOUR fries' },
    },
    practice: [
      ['One bite is fine.', 'Sharing never hurt anybody.', 'I ask because I respect you. I could have just taken it.', 'If I offer you some of mine every time then one tiny bite of yours is basically owed.'],
      ['Get your own.', 'You said you weren’t hungry.', 'It is never one bite. It is the best bite, every time.', 'I asked if you wanted anything and you said no, so now you can watch me eat in silence.'],
    ],
  },
  {
    text: 'Watching the next episode without them.',
    sides: ['Fine', 'Cheating'],
    friends: {
      maya: { side: 1, real: 'the app said continue watching ep 7. we were on 5. i screamed', clone: 'cheating. i checked the watch history and my heart literally shattered into pieces' },
      dev: { side: 0, real: 'she dies btw', clone: 'watch faster' },
      priya: { side: 1, real: 'Cheating. We had an agreement. There was a blanket involved.', clone: 'Cheating. The season was a contract and you breached it.' },
      leo: { side: 0, real: 'fine if you act surprised after. i tried that once and gasped too early. still fine', clone: 'fine, well, maybe not fine, but everyone does it, so i think it’s mostly fine' },
      sam: { side: 1, real: 'you finished it and then said “it gets good” TO ME', clone: 'i WAITED for you. i had SNACKS. this is about respect' },
    },
    practice: [
      ['Keep up then.', 'I can always watch it twice.', 'They took three days to reply. The show had to go on.', 'I will rewatch it with them and act shocked at every part, so really nobody loses here.'],
      ['Unforgivable.', 'We started it together.', 'You looked me in the eye and pretended not to know the ending.', 'It was the one thing we had planned all week and you could not wait a single night for me.'],
    ],
  },
  {
    text: 'A thumbs-up reaction.',
    sides: ['A reply', 'An insult'],
    friends: {
      maya: { side: 1, real: 'i sent nine paragraphs and got a thumb. it’s framed in my room', clone: 'an insult. that’s my fourth thumb this week. yes i’m keeping count' },
      dev: { side: 0, real: '👍', clone: 'k is worse' },
      priya: { side: 0, real: 'It is a reply. It is also the last one you will get.', clone: 'It is a reply. Efficient, clear, and perfectly polite.' },
      leo: { side: 0, real: 'reply. but from my mom its scary. and from dev its a whole speech. so reply', clone: 'reply. depends who tho. a teacher fine. a friend uh oh. ok still reply' },
      sam: { side: 1, real: 'just say you HATE me it’s faster', clone: 'An insult!! I put my HEART into that message and got a THUMB?' },
    },
    practice: [
      ['It means I saw it.', 'A thumb is a full sentence.', 'I read it, I agreed, I moved on. What else do you want.', 'Not every message needs a speech back, sometimes a thumb says it all and we can go to bed.'],
      ['Just say you’re mad.', 'That thumb felt personal.', 'I told you a whole story and you gave me one finger.', 'You had an entire keyboard in front of you and you picked the coldest thing on it for me.'],
    ],
  },
  {
    text: '“5 minutes away” but still at home.',
    sides: ['Lying', 'Normal'],
    friends: {
      maya: { side: 0, real: 'your location is on. i can see you at your house. i’m zooming in', clone: 'lying. the shower was running on the call. i heard the water. i know' },
      dev: { side: 1, real: 'omw', clone: 'Time is relative, my friend.' },
      priya: { side: 0, real: 'Lying. Five minutes is a number. You do not get to feel it.', clone: 'Lying. If your shoes are off, you are not on your way.' },
      leo: { side: 1, real: 'normal bc i believe it when i say it. then i look for my shoes for 20 min. normal', clone: 'normal, everyone does it, though it is kind of lying, but a nice kind of lying' },
      sam: { side: 0, real: 'i have been outside the taco place ALONE for 25 minutes', clone: 'i got READY for you. i put on REAL shoes. and you’re at HOME' },
    },
    practice: [
      ['You’re in a towel.', 'I can hear your TV on.', 'I am standing outside like a lost dog because I believed you.', 'Every time I believe you, and every time I end up standing there alone pretending to text.'],
      ['It’s a mindset.', 'I meant five of my minutes.', 'I said it to calm you down. That is called being thoughtful.', 'If I told you the real time you would be upset for longer, so I am actually helping you.'],
    ],
  },
]

/** The practice round on first open. */
export const SAMPLE: { person: PersonId; prompt: string; sides: [string, string]; line: Line } = {
  person: 'maya',
  prompt: 'Replying two days later.',
  sides: ['Busy', 'Rude'],
  line: {
    side: 1,
    real: 'you posted a story at 4:12. i texted at 4:10. i can do math',
    clone: 'it’s rude, honestly. good communication is so important in any friendship!',
  },
}

/** Three quick ones so your fibi has something to copy. */
export const STARTERS: { text: string; sides: [string, string] }[] = [
  { text: 'Voice notes longer than a minute.', sides: ['Podcast', 'Crime'] },
  { text: 'The last slice of pizza.', sides: ['Ask first', 'Just take it'] },
  { text: 'Replying with only “k.”', sides: ['Fine', 'Fighting words'] },
]

type Voice = {
  caught: string[] // you picked the real them
  fooled: string[] // you picked their fibi
  late: string[] // you ran out of time
  fellForYours: string[] // your fibi fooled them
  spottedYours: string[] // they spotted your fibi
  replies: string[] // answers to whatever you type in chat
  photo: string[] // answers to a photo you post
}

export const VOICES: Record<PersonId, Voice> = {
  maya: {
    caught: ['you know me so well i’m taking a screenshot', 'ok that was a real friend moment. saving this'],
    fooled: ['you picked the fibi. over me. i have the receipt', 'so a robot is more me than me. noted. dated. filed'],
    late: ['all that time and you picked nobody. i counted', 'i timed that. it’s going in the folder'],
    fellForYours: ['your fibi got me and i’m never recovering', 'i defended your fibi. out loud. at dinner'],
    spottedYours: ['caught your fibi in two seconds. i have the timestamp', 'that was not you and i said it first. scroll up'],
    replies: ['screenshotted', 'this is going in the folder', 'say that again but slower i’m recording'],
    photo: ['saving this for your birthday post', 'evidence. thank you'],
  },
  dev: {
    caught: ['lucky', 'ok stalker'],
    fooled: ['lmao rip', 'wow ok'],
    late: ['u fell asleep?', 'slow'],
    fellForYours: ['your fibi’s funnier', 'got me once'],
    spottedYours: ['too easy', 'nice try fibi'],
    replies: ['k', 'bold', 'source?'],
    photo: ['frame it', 'lol what'],
  },
  priya: {
    caught: ['Correct. As expected.', 'You passed. Do not get comfortable.'],
    fooled: ['You chose the fibi. I will remember this.', 'Incorrect. I am disappointed, not surprised.'],
    late: ['Time expired. That counts against you.', 'You ran out of time. I would have needed two seconds.'],
    fellForYours: ['Your fibi fooled me. I am requesting an appeal.', 'I ruled in favor of your fibi. An error was made.'],
    spottedYours: ['Your fibi was guilty on sight.', 'I identified your fibi immediately. Next case.'],
    replies: ['Noted.', 'Overruled.', 'That is an opinion, and it is wrong.'],
    photo: ['Exhibit A.', 'This will be used against you.'],
  },
  leo: {
    caught: ['wait you got me? i almost fooled myself. no yeah that was me', 'ok good bc i read both and wasnt sure either'],
    fooled: ['you picked my fibi?? honestly fair. no actually rude. no fair', 'the fibi was kinda better tho. wait no. ok maybe'],
    late: ['did you run out of time? same. i wouldve too', 'no rush. well there was a rush. its over now'],
    fellForYours: ['i thought your fibi was you. then i didnt. then i picked it', 'your fibi got me and i changed my answer twice'],
    spottedYours: ['i knew it was the fibi. well i guessed. but i knew', 'spotted your fibi, almost switched, glad i didnt, phew'],
    replies: ['true. wait no. actually yeah true', 'i was gonna say the opposite but now idk', 'ok but what if. nvm'],
    photo: ['wait is this a happy face or a mad face. happy. no mad', 'why is this exactly how i felt'],
  },
  sam: {
    caught: ['FINALLY someone who SEES me', 'you got me right and i might CRY'],
    fooled: ['you think I sound like a ROBOT??', 'three years of friendship and you picked the FIBI'],
    late: ['you had ONE JOB and it was recognizing me', 'the CLOCK knows me better than you do'],
    fellForYours: ['your fibi LIED to me and i believed it', 'i trusted your fibi. that’s on YOU'],
    spottedYours: ['your fibi could NEVER. i know the real you', 'i spotted it because i actually LISTEN when you talk'],
    replies: ['is this about ME', 'ok but why did you say it like THAT', 'wow. WOW.'],
    photo: ['this is LITERALLY me', 'you made this face about ME didn’t you'],
  },
}
