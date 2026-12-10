// Level briefings. Each level n: you are lvl<n>, find the password for lvl<n+1>.
// Must match box/nova/setup.py.

export const TIERS = [
  { id: 'perimeter', name: 'PERIMETER', from: 0, to: 9 },
  { id: 'vault', name: 'DATA VAULT', from: 10, to: 15 },
  { id: 'network', name: 'NETWORK', from: 16, to: 22 },
  { id: 'control', name: 'CONTROL', from: 23, to: 29 },
  { id: 'core', name: 'CORE', from: 30, to: 30 },
];

export const HINT_COST = [0.15, 0.25, 0.4]; // fraction of the level's points each hint tier costs
export const levelValue = (n) => 100 + 20 * n;

export const LEVELS = [
  {
    name: 'Handshake',
    story: 'You slipped in through a maintenance port somebody forgot to close. The shell is cold, but it answered.',
    goal: 'You are logged in as `lvl0`. The password for `lvl1` is in a file called `README` in your home directory. Read it, then paste the password into the key field to breach the next ring.',
    cmds: ['ls', 'cat', 'pwd'],
    hints: [
      '`ls` lists what is in the current directory. A new shell starts in your home directory.',
      '`cat <file>` prints a file to the screen.',
      'Run `cat README`. The password is on the last line.',
    ],
  },
  {
    name: 'Dashed',
    story: 'Ops gave this file a name that confuses scripts. It confuses people too.',
    goal: 'The password for `lvl2` is in a file called `--help` in your home directory.',
    cmds: ['ls', 'cat'],
    hints: [
      'Try `cat --help`. That prints cat\'s own help, not the file. Programs read anything starting with `-` as an option.',
      'You need a way to name the file that does not start with a dash, or a way to tell `cat` that the options are over.',
      '`cat ./--help` or `cat -- --help`',
    ],
  },
  {
    name: 'Quoted',
    story: 'Someone saved the key under a filename full of characters the shell hates.',
    goal: 'The password for `lvl3` is in a file in your home directory whose name has spaces, parentheses and an apostrophe in it.',
    cmds: ['ls', 'cat', 'Tab'],
    hints: [
      'The shell splits words on spaces, and `(`, `)` and `\'` mean special things to it.',
      'Wrap the whole name in double quotes, or press Tab and let the shell escape it for you.',
      '`cat "the key is in here (don\'t tell anyone).txt"`, or type `cat the` and press Tab.',
    ],
  },
  {
    name: 'Hidden',
    story: 'The archive looks empty. Archives that look empty usually are not.',
    goal: 'The password for `lvl4` is hidden somewhere inside the `archive` directory.',
    cmds: ['ls', 'cd', 'cat'],
    hints: [
      'In Linux, a file whose name starts with a dot is hidden from a plain `ls`.',
      '`ls -a` shows hidden entries. Look carefully at the names. One of them is not `.` or `..`.',
      'There is a directory literally named `...`. Run `ls -a archive/...` and then `cat` what is inside.',
    ],
  },
  {
    name: 'Signal / Noise',
    story: 'Twenty memory chunks from a crashed relay. Nineteen are garbage.',
    goal: 'The password for `lvl5` is in the only human-readable file in the `dump` directory.',
    cmds: ['ls', 'file', 'cat', 'reset'],
    hints: [
      'Using `cat` on a binary file can scramble your terminal. If that happens, type `reset`.',
      'The `file` command tells you what kind of data a file holds, and it takes many files at once.',
      'Run `file dump/*`, then `cat` the one that says ASCII text.',
    ],
  },
  {
    name: 'Needle',
    story: 'Sector storage: 240 blocks, and every one has a key in it. Only one key is real.',
    goal: 'The password for `lvl6` is in a file under `sectors/` that is **human-readable**, **exactly 1337 bytes**, and **not executable**. It is on the line that starts with `KEY:`.',
    cmds: ['find', 'file', 'ls -la', 'man find'],
    hints: [
      'Some files are hidden (their names start with a dot), so `ls` will not show everything. `find` sees every file.',
      '`find` can filter by size (`-size 1337c`, where `c` means bytes) and by permissions (`! -executable`). See `man find`.',
      'Run `find sectors -type f -size 1337c ! -executable`, then run `file` on what it finds to pick the text one.',
    ],
  },
  {
    name: 'Ghost',
    story: 'A service account named ghost left files all over the box. One of them was meant for you.',
    goal: 'The password for `lvl7` is in a file somewhere on the server (not in your home) that is **owned by user `ghost`**, **owned by group `lvl6`**, and **exactly 38 bytes**.',
    cmds: ['find', 'cat', '2>/dev/null'],
    hints: [
      '`find` can start at `/` and search the whole filesystem.',
      'Filter with `-user`, `-group` and `-size`. You will get a flood of "Permission denied" messages. Add `2>/dev/null` to throw the errors away.',
      'Run `find / -user ghost -group lvl6 -size 38c 2>/dev/null`.',
    ],
  },
  {
    name: 'Dead Links',
    story: 'The relay table is 200 symlinks. The relay died, and most of the links died with it.',
    goal: 'The `links` directory holds 200 symbolic links. Nearly all of them are broken or point at things you cannot read. One points to a readable file that holds the password for `lvl8`.',
    cmds: ['ls -l', 'find -L', 'readlink'],
    hints: [
      '`ls -l links` shows where each link points. A broken link points at something that does not exist.',
      'With `find -L`, find follows symlinks, so `-type f` then means "points at a regular file". `-readable` keeps only files you can read.',
      'Run `find -L links -type f -readable`, then `cat` the one it prints.',
    ],
  },
  {
    name: 'Haystack',
    story: 'Forty thousand intercepted transmissions. Your contact\'s callsign is NIGHTJAR.',
    goal: 'The password for `lvl9` is the token on the line of `intercepts.log` that callsign `NIGHTJAR` sent.',
    cmds: ['grep', 'wc -l', 'less'],
    hints: [
      'Scrolling will not work: the file is 40,000 lines long (check with `wc -l`).',
      '`grep` prints only the lines that match a pattern.',
      'Run `grep NIGHTJAR intercepts.log`. The password is the last field.',
    ],
  },
  {
    name: 'Singular',
    story: 'Every key in this ring was issued in batches. Except one.',
    goal: 'The password for `lvl10` is the only line in `keys.txt` that appears exactly once.',
    cmds: ['sort', 'uniq', 'wc'],
    hints: [
      '`uniq` only notices duplicates when they sit next to each other.',
      'Sort first, then pipe the result into `uniq`. `man uniq` has an option that prints only lines that are not repeated.',
      '`sort keys.txt | uniq -u`',
    ],
  },
  {
    name: 'Core Dump',
    story: 'The vault controller crashed and dumped its memory. Strings survive crashes.',
    goal: 'The password for `lvl11` is in `core.dump`. It is one of the few human-readable strings in there, right after a run of `>` characters.',
    cmds: ['strings', 'grep'],
    hints: [
      'The file is binary, so `cat` will spray garbage. `strings` pulls out only the readable runs of characters.',
      'Pipe `strings` into `grep` and keep only the lines that have the marker.',
      'Run `strings core.dump | grep ">>>>"`. Several of them are decoys. The password is the 32-character one.',
    ],
  },
  {
    name: 'Transmission',
    story: 'Relay 7 sent this in the clear. Well, almost.',
    goal: 'The password for `lvl12` is in `transmission.b64`. It is encoded, not encrypted.',
    cmds: ['base64', 'cat'],
    hints: [
      'The `.b64` extension is the clue. Base64 is a common way to turn any bytes into plain letters.',
      '`base64` encodes by default. Look in `man base64` for the decode flag.',
      '`base64 -d transmission.b64`',
    ],
  },
  {
    name: 'Shift',
    story: 'Ring twelve\'s security officer invented a cipher. Unfortunately, it is the oldest cipher there is.',
    goal: 'The password for `lvl13` is in `cipher.txt`. Every letter (a-z, A-Z) was shifted **7 places forward**: A became H, and Z wrapped around to G. Digits were left alone.',
    cmds: ['tr', 'cat'],
    hints: [
      'You need to shift every letter back 7 places: H becomes A, I becomes B, ... G becomes Z.',
      '`tr SET1 SET2` translates characters and understands ranges like `A-Z`. You can chain ranges together: `H-ZA-G`.',
      '`tr \'H-ZA-Gh-za-g\' \'A-Za-z\' < cipher.txt`',
    ],
  },
  {
    name: 'Offset',
    story: 'A megabyte of static, and a tip scrawled on a napkin: "skip 777777, read 32."',
    goal: 'The password for `lvl14` is the 32 bytes of `signal.bin` that start at **byte offset 777777** (counting from 0).',
    cmds: ['dd', 'tail -c', 'head -c', 'xxd'],
    hints: [
      'You want bytes here, not lines. Several tools can skip a given number of bytes.',
      '`dd` can skip input blocks and copy a fixed count. With `bs=1`, one block is one byte. Or use `tail -c +N`, which starts at byte N (counting from 1).',
      '`dd if=signal.bin bs=1 skip=777777 count=32 2>/dev/null`, or `tail -c +777778 signal.bin | head -c 32`',
    ],
  },
  {
    name: 'Personnel',
    story: 'The personnel database leaked. One badge still opens doors.',
    goal: '`personnel.csv` lists 3,000 crew. The password for `lvl15` is the `badge_token` of the only person whose clearance is exactly `OMEGA` **and** whose status is exactly `ACTIVE`.',
    cmds: ['head', 'awk', 'grep', 'cut'],
    hints: [
      'Look at the header with `head -3`. Fields are separated by commas. Careful: `INACTIVE` contains `ACTIVE`, and one department is called `OMEGA WING`.',
      '`awk -F,` splits each line on commas, and `$4` is the 4th field. awk can compare fields exactly with `==`.',
      '`awk -F, \'$4=="OMEGA" && $5=="ACTIVE"\' personnel.csv`',
    ],
  },
  {
    name: 'Matryoshka',
    story: 'A payload wrapped in layer after layer like a nesting doll, then dumped as hex for transport.',
    goal: '`payload.hex` is a hexdump of a file that was compressed and archived several times over. Peel off every layer to reach the password for `lvl16`.',
    cmds: ['mktemp -d', 'xxd -r', 'file', 'gzip', 'bzip2', 'xz', 'tar', 'mv'],
    hints: [
      'Work in a scratch directory: `cd $(mktemp -d)`. First turn the hexdump back into bytes with `xxd -r ~/payload.hex > data`.',
      'After every step, run `file data`. It tells you which tool comes next (gzip, bzip2, XZ or tar). `gzip -d` refuses files that do not end in `.gz`, so rename first, or use `gzip -dc file > out`.',
      'The order is bzip2, gzip, xz, tar (blob.bin), bzip2, gzip, tar (key.txt). Or do it in one pipeline: `xxd -r ~/payload.hex | bzip2 -dc | gzip -dc | xz -dc | tar xO | bzip2 -dc | gzip -dc | tar xO`',
    ],
  },
  {
    name: 'Keyring',
    story: 'No password this time. Just a key. Keys open doors.',
    goal: 'There is no password in your home, but `lvl17.key` is an SSH private key for user `lvl17`. Use it to log in as `lvl17` on this same machine (`localhost`). lvl17\'s password is in `/etc/breach_pass/lvl17`, and only lvl17 can read it.',
    cmds: ['ssh -i', 'cat', 'exit'],
    hints: [
      'SSH can log you in with a key file instead of a password. An SSH server is running on this box.',
      'The form is `ssh -i <keyfile> user@host`, and the host here is `localhost`.',
      'Run `ssh -i lvl17.key lvl17@localhost`, then `cat /etc/breach_pass/lvl17`. Type `exit` to come back.',
    ],
  },
  {
    name: 'Deleted',
    story: 'The uplink daemon cached a key, deleted the file, and never let go of it.',
    goal: 'Read `uplink.log`. A process running as you (`lvl17`) still holds the deleted cache file open, and the password for `lvl18` is inside it.',
    cmds: ['ps', 'pgrep', 'ls -l /proc', 'cat'],
    hints: [
      'On Linux, deleting a file only removes its name. The data lives on for as long as some process holds it open.',
      'Every process has a `/proc/<pid>/` directory, and `/proc/<pid>/fd/` holds links to its open files. `ps -u lvl17 -f` lists your processes.',
      'Find the PID of `nova-uplink`, run `ls -l /proc/<pid>/fd` (look for "(deleted)"), then `cat /proc/<pid>/fd/3`.',
    ],
  },
  {
    name: 'Socket',
    story: 'The vault daemon does not listen on the network. It listens on a file.',
    goal: 'A service is listening on the UNIX socket `/run/nova/vault.sock`. Talk to it. Give it the right password and it hands over the password for `lvl19`.',
    cmds: ['nc -U', 'socat', 'cat'],
    hints: [
      'A UNIX socket works like a network port but lives on the filesystem. `ls -l` shows it with type `s`.',
      '`nc -U <path>` connects to a UNIX socket. Once you are connected, the service tells you what it understands.',
      'Run `nc -U /run/nova/vault.sock`, type `HELP`, then `AUTH <password>`. Your own password is in `/etc/breach_pass/lvl18`.',
    ],
  },
  {
    name: 'Discovery',
    story: 'A relay is listening somewhere on this box. Nobody wrote the port down.',
    goal: 'A service listens on a TCP port **between 40000 and 50000** on `localhost`. Find it and send it your current (lvl19) password to get the password for `lvl20`.',
    cmds: ['ss', 'nc', 'nmap'],
    hints: [
      '`ss` shows socket statistics. Look for the options that mean TCP (`-t`), listening (`-l`) and numeric ports (`-n`).',
      '`ss -tln` lists every listening TCP port, and one of them is in the 40000s. Then run `nc localhost <port>` and type the password.',
      '`nc localhost <port> < /etc/breach_pass/lvl19`',
    ],
  },
  {
    name: 'Scan',
    story: 'Six services in the 31000s. Most just echo. One tells the truth, but only over TLS.',
    goal: 'Several services listen on `localhost` ports **between 31000 and 32000**. Some speak plain text and some speak only TLS (encrypted). Exactly one gives you the password for `lvl21` when you send it your current password. The rest just echo you back.',
    cmds: ['ss -tln', 'nmap', 'openssl s_client', 'ncat --ssl'],
    hints: [
      'First list the ports, with `ss -tln` or `nmap -p 31000-32000 localhost`.',
      '`nc` cannot speak TLS. `openssl s_client -connect localhost:PORT` can, and so can `ncat --ssl localhost PORT`. Plain-text ports fail the TLS handshake.',
      'For each port, try `openssl s_client -connect localhost:PORT -quiet < /etc/breach_pass/lvl20`. Keep `-quiet`: without it, s_client treats a line starting with R, Q or k as a command.',
    ],
  },
  {
    name: 'Badge',
    story: 'Someone left a delegated access badge lying around. It runs anything, as someone else.',
    goal: '`badge` in your home is a **setuid** program, so it runs as its owner, `lvl22`. Use it to read `/etc/breach_pass/lvl22`.',
    cmds: ['ls -l', './badge', 'cat'],
    hints: [
      'Run `ls -l badge` and look for the `s` in the permissions. That is setuid: the program runs with its owner\'s rights, not yours.',
      'Run `./badge` with no arguments to see how to use it.',
      '`./badge cat /etc/breach_pass/lvl22`',
    ],
  },
  {
    name: 'Callback',
    story: 'The handshake relay only ever calls out. You had better be listening when it does.',
    goal: '`callback` (setuid lvl23) connects to a localhost port you choose, reads one line, and if that line is the lvl22 password, sends back the password for `lvl23`. You have to be listening on that port first.',
    cmds: ['nc -l', './callback', '&', '+ tab'],
    hints: [
      'You need two things running at once: a listener and the callback. Open a second terminal tab (the + in the tab bar), or put one in the background with `&`.',
      '`nc -l -p 4444` listens on port 4444. Whatever you type (or pipe) into it goes to whoever connects.',
      'Tab A: `nc -l -p 4444 < /etc/breach_pass/lvl22`. Tab B: `./callback 4444`. The answer shows up in tab A.',
    ],
  },
  {
    name: 'Clockwork',
    story: 'The maintenance bots still run on schedule, long after the crew left.',
    goal: 'A program runs automatically every minute from **cron**. Work out what it does: it leaves the password for `lvl24` somewhere. Start in `/etc/cron.d/`.',
    cmds: ['ls /etc/cron.d', 'cat'],
    hints: [
      '`ls /etc/cron.d` lists the scheduled jobs. `cat` one to see which user runs which command.',
      'The lvl24 job runs a script. `cat` that script to see where it writes.',
      'Run `cat /usr/local/bin/nova-clock-24`, then `cat` the `/tmp/.k_...` file it writes. You cannot `ls /tmp`, but you can read a file by its exact name.',
    ],
  },
  {
    name: 'Hashed',
    story: 'The next bot hides its keys at addresses only it can compute. So compute them.',
    goal: 'Another cron job in `/etc/cron.d/` runs as `lvl25`. Read its script and work out where it puts the password for `lvl25`.',
    cmds: ['cat', 'md5sum', 'whoami'],
    hints: [
      'Read the lvl25 script line by line. What will `$(whoami)` be when cron runs it as lvl25?',
      'You can run the same pipeline yourself. Just put in the user the job runs as.',
      '`cat /tmp/$(echo "nova vault lvl25" | md5sum | cut -d " " -f 1)`',
    ],
  },
  {
    name: 'Dead Drop',
    story: 'The drop box executes whatever it finds. That is not a bug. It is a door.',
    goal: 'A cron job running as `lvl26` executes every lvl25-owned script in `/var/spool/nova/drop/`, then deletes it. Write a script that hands you the password for `lvl26`. This is your first real program, so keep a copy, and be patient: cron runs once a minute.',
    cmds: ['mktemp -d', 'chmod', 'nano', 'vi', 'printf'],
    hints: [
      'Read `/usr/local/bin/nova-drop-26` first. Your script runs as lvl26, so it can read `/etc/breach_pass/lvl26`, but it has to write the result somewhere you can read it.',
      'Make a scratch dir with `mktemp -d` and `chmod 777` it so lvl26 can write there. Your script needs a `#!/bin/bash` first line and must be executable (`chmod +x`).',
      '`d=$(mktemp -d); chmod 777 $d; printf \'#!/bin/bash\\ncat /etc/breach_pass/lvl26 > %s/pw\\n\' $d > /var/spool/nova/drop/job.sh; chmod 755 /var/spool/nova/drop/job.sh`, then wait up to a minute and run `cat $d/pw`.',
    ],
  },
  {
    name: 'Combination',
    story: 'A combination lock with ten thousand possibilities and no lockout. Bad design.',
    goal: 'A service on `localhost` port `30002` gives you the password for `lvl27` if you send the lvl26 password and a secret **4-digit PIN** (0000-9999) on one line. There is no way to know the PIN, so try every one.',
    cmds: ['nc', 'for', 'seq -w', 'grep -v'],
    hints: [
      'Try one by hand: run `nc localhost 30002` and type `<password> 1234`. The service accepts many lines on a single connection.',
      'Generate all 10,000 lines with a loop and pipe them into a single `nc`. `seq -w 0 9999` prints zero-padded numbers.',
      '`p=$(cat /etc/breach_pass/lvl26); for i in $(seq -w 0 9999); do echo "$p $i"; done | nc localhost 30002 | grep -v Wrong`',
    ],
  },
  {
    name: 'Archaeology',
    story: 'Sec-ops swears every credential was purged and every stale branch deleted. Git remembers.',
    goal: 'The git repository `/srv/git/blackbox.git` once held the password for `lvl28`. The password was removed, and so was the branch it lived on.',
    cmds: ['git clone', 'git log -p', 'git fsck', 'git show'],
    hints: [
      'Clone it into a scratch dir: `cd $(mktemp -d) && git clone /srv/git/blackbox.git && cd blackbox`. `git log -p` shows the history, but the credential in there is marked ROTATED. That one is a decoy.',
      'Deleting a branch deletes its name, not its commits. Git calls a commit that no branch points to "dangling", and `git fsck` can find them.',
      'Run `git fsck --lost-found`, then `git show <id>` for the dangling commit.',
    ],
  },
  {
    name: 'Jail',
    story: 'Ring 28 is run by a console that will not let you leave.',
    goal: 'lvl28\'s login shell is not bash. It is NOVATERM, a locked-down menu. Open a terminal as lvl28 and break out. The password for `lvl29` is in `~/.vault/key`.',
    cmds: ['less', 'h', '!', ':e'],
    hints: [
      'Every menu option runs a real program. Which of them is the most powerful?',
      'The manual opens in `less`. Pagers have commands of their own. Press `h` inside it to see them.',
      'Inside less, type `!sh` and press Enter to get a shell, then `cat ~/.vault/key`. Or type `:e /home/lvl28/.vault/key` to open the file directly.',
    ],
  },
  {
    name: 'Hijack',
    story: 'The final diagnostics tool runs as the core\'s service account, and it trusts your PATH.',
    goal: '`nova-diag` is a setuid program owned by `lvl30` that runs the `uptime` command. Make it run something else instead, and read `/etc/breach_pass/lvl30`.',
    cmds: ['strings', 'PATH', 'mktemp -d', 'chmod'],
    hints: [
      'When a program runs `uptime` with no full path (like `/usr/bin/uptime`), the shell searches each directory in `$PATH`, in order.',
      'Put your own executable script called `uptime` in a scratch dir, then run nova-diag with that dir at the front of PATH: `PATH=/your/dir:$PATH ./nova-diag`.',
      '`d=$(mktemp -d); chmod 755 $d; printf \'#!/bin/sh\\ncat /etc/breach_pass/lvl30\\n\' > $d/uptime; chmod 755 $d/uptime; PATH=$d:$PATH ./nova-diag`. The chmod on the dir matters: lvl30 has to be able to get inside it.',
    ],
  },
  {
    name: 'Core',
    story: 'Every ring is breached. The vault is open.',
    goal: 'You made it. Open a shell as `lvl30` and read `CORE.txt`.',
    cmds: ['cat'],
    hints: [],
  },
].map((l, n) => ({ n, ...l }));

export const LAST = LEVELS.length - 1; // 30
export const tierOf = (n) => TIERS.find((t) => n >= t.from && n <= t.to);
