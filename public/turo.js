// TURO, the station's maintenance-bot-turned-tutor. Explains the tools for the current
// ring or challenge, one at a time, and reacts to what you do.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');

const LESSONS = {
  ls: 'lists the files in a directory. Add `-la` to see hidden files too.',
  cat: 'prints a file to the screen.',
  pwd: 'tells you which directory you are standing in.',
  cd: 'moves you into another directory.',
  file: 'guesses what kind of data a file holds, whatever its name says.',
  find: 'searches a whole directory tree. Combine tests like `-size`, `-user` and `-perm`.',
  grep: 'prints only the lines that match a pattern. `-v` flips it, `-E` unlocks regex.',
  wc: 'counts lines, words and bytes. `wc -l` is the quick line count.',
  less: 'pages through long files. `/` searches, `q` quits.',
  sort: 'orders lines. Pair it with `uniq` to find repeats.',
  uniq: 'collapses neighbouring duplicate lines. `-u` keeps only the lines that appear once.',
  strings: 'pulls human-readable text out of binary files.',
  base64: 'decodes or encodes base64. It is encoding, not encryption, so anyone can undo it.',
  tr: 'swaps characters one for one. It is the heart of a Caesar or ROT cipher.',
  dd: 'copies raw bytes. `skip=` and `count=` let you cut out an exact slice.',
  xxd: 'shows a hex dump of a file. `-r` turns a hex dump back into bytes.',
  head: 'shows the start of a file. `-c` counts bytes instead of lines.',
  tail: 'shows the end of a file. `-c` counts bytes instead of lines.',
  awk: 'a tiny language for columns, like `awk -F, \'$3=="OMEGA"\'`.',
  cut: 'slices out columns of a file by delimiter.',
  gzip: 'compresses or decompresses with gzip. Check `file` to see which layer you have.',
  bzip2: 'compresses or decompresses with bzip2.',
  xz: 'compresses or decompresses with xz.',
  tar: 'bundles files together. `tar xf` unpacks one.',
  mv: 'renames or moves a file. Handy when a program insists on a certain filename.',
  ssh: 'logs in to another account or machine. `-i` picks the key file.',
  ps: 'lists running processes and who owns them.',
  pgrep: 'finds a process by name.',
  nc: 'netcat, a raw network or socket connection you can type into.',
  ncat: 'netcat with extras like TLS (`--ssl`).',
  socat: 'connects two data streams, including sockets and TLS.',
  ss: 'shows listening ports and sockets. `-tln` lists TCP listeners.',
  nmap: 'scans a host for open ports. Use a port range when you have one.',
  openssl: 'speaks TLS by hand. `s_client` connects to an encrypted service.',
  md5sum: 'computes a checksum of a file, so you can tell if two files match.',
  whoami: 'prints the user you are logged in as.',
  chmod: 'changes file permissions. `+x` makes a file runnable.',
  nano: 'a friendly terminal text editor. `Ctrl+O` saves, `Ctrl+X` exits.',
  vi: 'a modal editor. `i` to type, `Esc` then `:wq` to save and quit.',
  printf: 'prints formatted text and can emit raw bytes with `\\x41` escapes.',
  seq: 'prints a run of numbers. `-w` pads them to equal width, perfect for brute-forcing PINs.',
  git: 'tracks history. Old commits often still hold things somebody deleted.',
  curl: 'makes web requests from the terminal. `-v` shows headers, `-b` sends cookies.',
  unzip: 'extracts zip archives. Check `zipinfo` first for anything odd.',
  zipinfo: 'lists a zip\'s members and metadata without extracting it.',
  python3: 'handy for quick decoding and maths when a one-liner will not do.',
  objdump: 'disassembles or dumps sections of a binary.',
  jq: 'filters and reshapes JSON.',
  bash: 'the shell itself. Loops (`for`) and variables solve a lot of puzzles.',
  man: 'the manual. `man <command>` is the answer to most "how does this work" questions.',
  readlink: 'shows where a symbolic link points.',
  mktemp: 'makes a scratch directory you are allowed to write to.',
};

const EXAMPLES = {
  ls: 'ls -la', cat: 'cat README', cd: 'cd archive', file: 'file mystery', find: 'find / -user ghost -size 38c 2>/dev/null',
  grep: 'grep -v noise log.txt', wc: 'wc -l keys.txt', sort: 'sort keys.txt | uniq -u', uniq: 'sort f | uniq -c', strings: 'strings core.dump | less',
  base64: 'base64 -d transmission.b64', tr: "tr 'A-Za-z' 'T-ZA-St-za-s' < cipher.txt", dd: 'dd if=signal.bin bs=1 skip=777777 count=32',
  xxd: 'xxd -r payload.hex > out', head: 'head -c 32 file', tail: 'tail -c 32 file', cut: 'cut -d, -f1 data.csv', tar: 'tar xf data.tar',
  ssh: 'ssh -i lvl17.key lvl17@localhost', ss: 'ss -tln', nmap: 'nmap -p 40000-50000 localhost', nc: 'nc localhost 4444',
  openssl: 'openssl s_client -connect localhost:5000', chmod: 'chmod +x script', seq: 'seq -w 0000 9999', curl: 'curl -v localhost:8080',
  git: 'git log -p', unzip: 'unzip -l archive.zip', jq: "curl -s localhost/api | jq '.items[]'", man: 'man find', readlink: 'readlink link1',
  md5sum: 'md5sum *', whoami: 'whoami', ps: 'ps aux', pwd: 'pwd',
};
const MILESTONES = { 1: 'First blood! The station will remember you.', 5: 'Five down. You are getting a feel for this.', 10: 'Ten solved! Double digits, nice.', 20: 'Twenty! The station is starting to light up.', 30: 'Thirty! I am running out of things to teach you.', 45: 'Everything breached. I am so proud I could short-circuit.' };
const IDLE = ['Still on this one? Read the goal again, word by word. It is often very literal.', 'Tip: run `man` on a command you are unsure about. That is how the pros do it.', 'A hint costs a few points, but a stuck hour costs more.'];

const WELCOME = [
  'Beep boop! I am TURO, the station\'s old maintenance bot. I will explain every tool as you go.',
  'Stuck? Click me and I will explain the next tool on this level.',
];
const CHEER = ['Core temp rising. That was neat work!', 'Breached! I felt that in my circuits.', 'Nailed it. I will remember that trick.', 'Another one down. You are getting good.'];
const NUDGE = ['Not quite. Check for stray spaces or a missing character.', 'Close, maybe? Look at the exact output again.', 'Denied. Re-read the goal; it is usually very literal.'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
export { LESSONS, EXAMPLES };
export const toolOf = (c) => c.trim().split(/\s+/)[0].replace(/^\.\//, '');

export function initTuro(root) {
  root.innerHTML = `<div class="turo-bubble" id="turoBubble" role="status" aria-live="polite" hidden></div>
    <button class="turo-btn" id="turoBtn" type="button" aria-label="Ask TURO to explain a tool" title="Click for a tip">
      <svg viewBox="0 0 80 96" aria-hidden="true">
        <line class="t-ant" x1="40" y1="14" x2="40" y2="3"/><circle class="t-ant-dot" cx="40" cy="3" r="3"/>
        <rect class="t-head" x="12" y="14" width="56" height="40" rx="14"/>
        <rect class="t-visor" x="19" y="22" width="42" height="24" rx="10"/>
        <g class="t-eyes"><ellipse cx="32" cy="34" rx="4.5" ry="6"/><ellipse cx="48" cy="34" rx="4.5" ry="6"/></g>
        <path class="t-mouth" d="M34 49 Q40 52 46 49"/>
        <rect class="t-body" x="20" y="58" width="40" height="28" rx="9"/>
        <circle class="t-light" cx="40" cy="72" r="5"/>
        <rect class="t-arm" x="8" y="62" width="9" height="18" rx="4.5"/><rect class="t-arm r" x="63" y="62" width="9" height="18" rx="4.5"/>
      </svg></button>`;
  const bubble = root.querySelector('#turoBubble'), btn = root.querySelector('#turoBtn');
  let queue = [], timer = 0, idle = 0, welcomed = false, lastKey = '', enabled = true;

  function say(msg, mood = '', ms = 9000) {
    if (!enabled) return;
    bubble.innerHTML = fmt(msg); bubble.hidden = false;
    btn.dataset.mood = mood;
    clearTimeout(timer);
    if (ms) timer = setTimeout(() => { bubble.hidden = true; btn.dataset.mood = ''; }, ms);
  }

  // Called whenever a ring or challenge is shown: queue its tools for TURO to teach.
  function setTools(cmds, key) {
    if (key === lastKey) return;
    lastKey = key;
    queue = [...new Set((cmds || []).map(toolOf))].filter((t) => LESSONS[t]).map((t) => `\`${t}\` ${LESSONS[t]}${EXAMPLES[t] ? ` Example: \`${EXAMPLES[t]}\`` : ''}`);
    clearTimeout(idle);
    if (enabled) idle = setTimeout(() => say(pick(IDLE), 'think', 12000), 150000);
    if (!welcomed) { welcomed = true; say(WELCOME[0], 'happy'); return; }
    say(queue.length ? 'New level! Click me if you want a rundown of the tools.' : 'New level. No new tools, just your wits.', '', 5000);
  }
  bubble.onclick = () => { bubble.hidden = true; };
  btn.onclick = () => {
    if (queue.length) { const m = queue.shift(); say(`${m}${queue.length ? ` (${queue.length} more, click me)` : ''}`, 'think', 16000); }
    else say(pick(['Try `man <command>` for anything unfamiliar. Reading the manual is a real skill.', 'Run `ls -la` first. Hidden files hide a lot of secrets.', 'Stuck? Request a hint. They cost points, but learning is free.', WELCOME[1]]), 'happy');
  };
  return {
    say, setTools,
    cheer: (solved) => say(MILESTONES[solved] || pick(CHEER), 'happy', MILESTONES[solved] ? 9000 : 6000),
    enable: (on) => { enabled = on; root.hidden = !on; if (!on) { bubble.hidden = true; clearTimeout(idle); } },
    tip: () => btn.click(),
    nudge: () => say(pick(NUDGE), 'sad', 6000),
    hint: () => say('Hints cost points, but there is no shame in them. Learn the trick and it is yours.', 'think', 6000),
  };
}
