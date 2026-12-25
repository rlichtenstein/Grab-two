# Grab Two and Fight!

A cartoon battle game. A random room, 30 seconds to grab two things, one minute to describe your attack. An AI judge scores each attack for creativity and deadliness. Leave out either of the two things you grabbed and you get zero for creativity.

Play it: https://grab-two-fight.vercel.app

## Ways to play

- **Two devices, both at once.** One player challenges a friend and sends the link or the 4-letter code.
- **Pass one phone.**
- **Against the computer.** Three opponents.

## What is where

| File | What it does |
| --- | --- |
| `public/rooms.js` | Every room, item, spell and computer opponent. Start here to add more. |
| `public/music.js` | The battle tunes for the title screen and each room, played live by the page. |
| `public/app.js` | The game itself: screens, clocks, scoring, two-phone play. |
| `public/comic.js` | The comic strip after each round, drawn from the game's own art. The judge picks what it shows. |
| `public/draw.js` | Turns the picture strings in `rooms.js` into drawings. |
| `public/index.html` | The page and its styles. |
| `api/room.js` | Two-phone rooms. Kept in Vercel's Runtime Cache for a few hours. |
| `api/ai.js` | The computer opponent, and the judge for games on one phone. |
| `lib/judge.js` | The judge's instructions, and checks on what players send. |
| `api/paint.js`, `lib/paint.js` | The painted picture after each round, with its own daily limit. The comic shows until it is ready, and stays if there is none. |
| `lib/ai.js` | Calls Claude through Vercel AI Gateway, with limits per person and per day. |

A new room also needs a tune with the same name in `public/music.js`.

## The AI judge

The site signs in to Vercel AI Gateway with the token Vercel gives it, so there is no key in this code. The Vercel account needs a card on file.

It tries Claude first, which needs paid AI Gateway credit, then two models that Vercel's free credit covers. The list is at the top of `lib/ai.js`. If none of them answers, players score the round themselves.
