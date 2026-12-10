# BREACH // NOVA-9

A Bandit-style Linux wargame on a real box. Thirty security rings around a derelict orbital vault: each ring is a Linux user, and each one holds the password for the next.

- `breach` starts the server on http://localhost:5010 and opens it (`breach stop` stops it, `breach --no-open` starts it without opening)
- The box is a Docker container (`breach-box`, no network). It's built from `box/` automatically whenever those files change.
- Passwords come from `data/seed` (sha256), so they stay the same across rebuilds. Progress is in `data/progress.json`.

## Layout
- `box/`: Dockerfile, level generator (`nova/setup.py`), network daemons, setuid helpers (`src/*.c`)
- `lib/`: level briefings and hints, password derivation, progress, Docker lifecycle and TTY exec
- `public/`: UI (station map, briefing, xterm.js terminals)

## Tests
- `docker exec -i breach-box bash -s < test/solve.sh` plays every level, as its real user, using the intended solution, and checks isolation
- `npm test` is an end-to-end API, terminal and origin-check suite (needs the box running)

Spoilers: the solutions are in `test/solve.sh` and in the hints in `lib/levels.mjs`.
