# BREACH: design (2026-12-10, approved in chat)

**Why:** user is bored and wants a Bandit-style Linux wargame: same difficulty, much cooler site and terminal. Original levels and story (not a copy of OverTheWire's).

**Goals:** about 30 levels at Bandit's difficulty curve on a real Linux box, a gorgeous breach map, a great in-browser terminal, hints and score.
**Non-goals:** multiplayer, accounts, internet hosting.
**Anti-goals:** a fake or simulated shell (it would be too easy); levels that leak each other's passwords; players being able to get root.

**Approaches considered:** (1) real Docker box plus xterm.js: picked, because it's real Linux and Docker is already running; (2) a simulated JS shell: rejected, too shallow for nc, cron and setuid levels; (3) a real VM: too heavy.

**Design**
- Docker container `breach-box` (Debian, hostname nova9, --network none, resource limits). Users lvl0..lvl30. Each password is sha256(seed:level) and lives in /etc/breach_pass/lvlN (mode 400). The seed is host file data/seed, mounted root-only, so the server can compute passwords itself and they stay the same across rebuilds.
- The entrypoint builds every level from the passwords and starts sshd (localhost), cron and the python port daemons.
- Node server (:5010): static UI plus a WebSocket that runs `su -l lvlN` through the Docker exec API (dockerode, TTY, resize). Submitting a password unlocks the next level. Progress, hints and points go in data/progress.json.
- UI: an SVG breach map of nodes, a level panel (briefing, goal, useful commands, password box, 3-tier hints), xterm.js with a CRT glow and scanlines, tabs for several shells.
- Launcher `breach` (start, stop, reset) and a Project Hub entry.

**Left to the builder:** exact level contents, story text, visuals.
