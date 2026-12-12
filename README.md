# BREACH // NOVA-9

The ultimate nerd playground, on a real Linux box in your browser. A derelict
orbital station with several **wings** you switch between, sharing one score and streak:

- **The Rings** — a Bandit-style wargame. Thirty security rings, each a Linux user that
  holds the password for the next.
- **CTF Bay** — a jeopardy board of 15 original challenges across crypto, forensics, web,
  reversing, pwn and misc. Capture `BREACH{...}` flags; you work on the box as the `ctf` user.

- `breach` starts the server on http://localhost:5010 and opens it (`breach stop` stops it, `breach --no-open` starts it without opening)
- The box is a Docker container (`breach-box`, no network). It's built from `box/` automatically whenever those files change.
- Passwords come from `data/seed` (sha256), so they stay the same across rebuilds. Progress is in `data/progress.json`.

## Layout
- `box/`: Dockerfile, level generator (`nova/setup.py`), CTF generator (`nova/ctf.py`),
  web/pwn services (`nova/ctf_web.py`), network daemons, C helpers (`src/*.c`)
- `lib/`: rings catalog (`levels.mjs`), CTF catalog (`ctf.mjs`), password + flag derivation,
  multi-wing progress, Docker lifecycle and TTY exec
- `public/`: UI — wing switcher, station map, ship schematic (`ship.js`, key `S`), TURO the tutor mascot (`turo.js`, key `T`, toggle in Settings), tutor drawer with coach checklist, cheat sheet and quiz (`tutor.js`, key `L`), CTF board, xterm.js terminals

## Tests
- `docker exec -i breach-box bash -s < test/solve.sh` plays every ring with the intended solution and checks isolation
- `docker exec -i breach-box bash -s < test/ctf-solve.sh` captures every CTF flag the intended way
- `npm test` is an end-to-end API, terminal and origin-check suite (needs the box running)

Spoilers: the solutions are in `test/solve.sh` and `test/ctf-solve.sh`, and in the hints in `lib/levels.mjs` and `lib/ctf.mjs`.
