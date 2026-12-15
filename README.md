# Own Opus

*A browser game about whether a copy can make something of its own, built as an experiment in how far an
AI-integrated development process can take one developer.*

> **Alpha.** Desktop Chrome, keyboard and mouse. Play: https://komogortev.github.io/own-opus/ ·
> Feedback: [issues](https://github.com/komogortev/own-opus/issues)

## Why I built it

Own Opus started as a one-week spike with a blunt question: how close can an AI-integrated development process get to
a finished Three.js experience if you aim straight at the final goal instead of the next milestone? I set the
direction and made the calls; AI coding agents built, tested and documented the work in parallel sessions. The world
engine (a star system, orbits, a ship with orbit capture, a planet you can walk all the way round) arrived in about a
day and a half, far sooner than I expected. So I spent the rest of the time on the harder question: how much effort
does it take to fill an empty world with a living experience? The answer is this game. The lesson I took from it:
once a system has a measurable test, the model is no longer the bottleneck. Taste, decisions and the people who play
it are.

## The game

You wake on an orbital station as a copy of Wolfgang Amadeus Mozart, rebuilt from the record. Over a few days the
public comes to see you: a zoo, a reception, a concert. You can play the record, or something you lived, or a melody
of your own. The game does not tell you whether the copy is his own person. You decide.

## The flight

Free roam starts on the station. At dock 3 a small yacht, the Tern, is berthed: board her, take the helm at the
pilot bed, and fly out to Earth, Mars or the Moon, land anywhere on the surface and step out to walk. Readouts mark
the bodies and places on the way with their distance, and G engages the autopilot. Keys are shown at the helm.

## What I learned about the process

- **Systems with a test are cheap now.** Each engine slice (shell, orbits, planet generator, ship, surface walk,
  scale unification) took one session and passed its exit test; my corrections were about look and feel,
  not function.
- **Filling the world is where the hours go.** Layout, look, dialogue and pacing needed my eye every round; each round
  of play opened more questions than it closed.
- **Checks have to be able to fail.** Checks were first run against a planted defect. It repeatedly caught mistakes
  in the agents' own checks, not only in the game code.
- **Throughput scales, attention does not.** The work grew from three sessions a day to about two dozen; the limit became how
  much I could review, not how much could be built.

The working structure behind this (parallel sessions, written contracts, checks that must fail first) is published as a
kit you can copy: [claude-code-harness](https://komogortev.github.io/claude-code-harness/).

## The code, briefly

- **Universe on discrete scale layers:** star system, orbit and surface from one scale source in metres; a reference
  frame tree; a ship with mass, sphere-of-influence lock and orbit assist; a cube-sphere terrain quadtree with
  geomorphed tiles and Rapier colliders streamed near the player; point gravity.
- **Station:** a drum interior on three decks with a lift, doors, NPC crowds on a nav grid with schedules, and an
  episode director (Opening → Zoo → Reception → Concert).
- **Narrative:** choices with stances, motifs that build an opus, a melody keyboard that records onto a cassette
  played at the concert, outcomes by mode.
- **Render tier:** primitives, toon shading and instancing; no imported models; synthesised sound.

Stack: Vue 3, Vite, Pinia, Tailwind, three.js 0.187, Rapier 0.14, vite-plugin-pwa. Tests: Vitest.

```
pnpm install
pnpm dev        # play locally
pnpm test       # test suite
pnpm build      # type-check, build, precache budget check
```

## Credits

Premise inspired by James Blish, "A Work of Art" (1956). Mozart's music is public domain; no recordings are used.

## Licence

Not chosen yet: all rights reserved until a licence file is added.
