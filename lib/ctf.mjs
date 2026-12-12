// CTF BAY challenge catalog. Flags come from the seed (lib/flag.mjs); the box
// (box/nova/ctf.py) builds the artifacts. Ids must match the box exactly.

export const CATS = [
  { id: 'crypto', name: 'Crypto', blurb: 'Break the ciphertext.' },
  { id: 'forensics', name: 'Forensics', blurb: 'Files that hide more than they show.' },
  { id: 'web', name: 'Web', blurb: 'Services on localhost. Bring curl.' },
  { id: 'reversing', name: 'Reversing', blurb: 'Take the binary apart.' },
  { id: 'pwn', name: 'Pwn', blurb: 'Find the bug. Abuse it.' },
  { id: 'misc', name: 'Misc', blurb: 'Everything else.' },
];

export const CTF = [
  // ---------------- crypto
  {
    id: 'crypto-xor', cat: 'crypto', title: 'Single Malt', value: 100,
    story: 'A byte of key is not a key. It is a speed bump.',
    prompt: 'In `crypto/xor_cipher.hex`, the flag was XORed byte-by-byte with one secret byte (0–255). Recover it.',
    cmds: ['xxd', 'python3', 'cat'],
    hints: [
      'There are only 256 possible keys. You can try every one of them.',
      'Read the hex into bytes, then for each candidate key 0–255, XOR the whole thing and check whether the result starts with `BREACH{`.',
      'In python: `d=bytes.fromhex(open("crypto/xor_cipher.hex").read().strip())` then loop `k in range(256)` and test `bytes(b^k for b in d).startswith(b"BREACH{")`.',
    ],
  },
  {
    id: 'crypto-rxor', cat: 'crypto', title: 'On Repeat', value: 200,
    story: 'A short key used over and over is a short key you already know most of.',
    prompt: '`crypto/stream.b64` is base64 of a repeating-key XOR ciphertext. The key is **5 bytes**. The flag starts with `BREACH{`.',
    cmds: ['base64', 'python3'],
    hints: [
      'You know the first 7 plaintext bytes: `BREACH{`. XOR known plaintext against the ciphertext to recover key bytes.',
      'The key is 5 bytes, so the first 5 characters of `BREACH` reveal the whole key. Then XOR the whole ciphertext with the repeating key.',
      '`key = bytes(ct[i] ^ b"BREACH{"[i] for i in range(5))`, then `bytes(ct[i] ^ key[i%5] for i in range(len(ct)))`.',
    ],
  },
  {
    id: 'crypto-rsa', cat: 'crypto', title: 'Cube Juice', value: 300,
    story: 'Textbook RSA with a tiny exponent and a short message. No padding, no problem.',
    prompt: '`crypto/rsa.txt` gives `n`, `e = 3` and `c`. The message is short, so `m³` never wrapped around `n`.',
    cmds: ['python3'],
    hints: [
      'If `m³ < n`, then `c = m³` with no modular reduction at all. So you never need to factor `n`.',
      'You just need the integer cube root of `c`. Then turn that integer back into bytes.',
      'Binary-search for the `m` with `m**3 == c` (or use `round(c ** (1/3))` and fix off-by-one), then `m.to_bytes((m.bit_length()+7)//8, "big")`.',
    ],
  },
  // ---------------- forensics
  {
    id: 'for-zip', cat: 'forensics', title: 'Read the Label', value: 100,
    story: 'Archives carry notes. People forget to delete them.',
    prompt: 'The flag is hidden in `forensics/manifest.zip` — not in a file inside it.',
    cmds: ['unzip', 'strings', 'zipinfo'],
    hints: [
      'A zip file can carry a free-text comment that is not any of its entries.',
      '`unzip -z manifest.zip` prints the archive comment. `strings` would find it too.',
    ],
  },
  {
    id: 'for-carve', cat: 'forensics', title: 'Appended', value: 200,
    story: 'Two files in a trench coat. The second one starts where you stop looking.',
    prompt: '`forensics/sensor.dat` begins like a photo, but another file is concatenated after the image data. Carve it out.',
    cmds: ['grep -aboP', 'dd', 'unzip', 'binwalk-by-hand'],
    hints: [
      'A zip archive always begins with the magic bytes `PK\\x03\\x04`. Find where those appear in the file.',
      '`grep -aboP "PK\\x03\\x04" sensor.dat` gives you the byte offset. Then `dd` from that offset into a new `.zip`.',
      '`dd if=sensor.dat of=out.zip bs=1 skip=<offset>`, then `unzip -p out.zip`.',
    ],
  },
  {
    id: 'for-stego', cat: 'forensics', title: 'Low Bit', value: 300,
    story: 'The picture is noise. The noise is the picture.',
    prompt: '`forensics/capture.ppm` is a P6 image. The flag is in the **least significant bit of each pixel byte**, MSB-first, 8 bits per character, ending at a NUL.',
    cmds: ['python3', 'head', 'xxd'],
    hints: [
      'A P6 PPM has a short text header (`P6`, width height, `255`) then raw RGB bytes. Skip past the header to the pixel data.',
      'Take `byte & 1` for each pixel byte to get a bit. Group bits into bytes (8 at a time), stop at a 0 byte.',
      'Read the file, split off the header on the 4th newline, then `bits = "".join(str(b&1) for b in pixels)` and decode 8 bits at a time until you hit `0`.',
    ],
  },
  // ---------------- web
  {
    id: 'web-source', cat: 'web', title: 'View Source', value: 100,
    story: 'The first rule of leaving notes in the HTML is do not leave notes in the HTML.',
    prompt: 'Fetch the lobby at `http://localhost:8080/` and read it carefully.',
    cmds: ['curl', 'grep'],
    hints: [
      'Browsers hide HTML comments. `curl` does not.',
      '`curl -s http://localhost:8080/` and look at the full response, comments included.',
    ],
  },
  {
    id: 'web-cookie', cat: 'web', title: 'Staff Only', value: 200,
    story: 'The door checks for a badge. It does not check who the badge belongs to.',
    prompt: '`GET /vault` turns guests away. Staff browsers carry an access cookie. Set it yourself.',
    cmds: ['curl -b', 'curl -v'],
    hints: [
      'The 403 response hints that staff set a cookie. The server is looking for `access=granted`.',
      '`curl -b "access=granted" http://localhost:8080/vault`.',
    ],
  },
  {
    id: 'web-traversal', cat: 'web', title: 'Up and Out', value: 300,
    story: 'A file reader that reads any file you name will read files you were not meant to name.',
    prompt: '`GET /read?doc=<name>` serves documents by filename, with no sanitizing. A `staff_flag` sits one directory above the document folder.',
    cmds: ['curl', '../'],
    hints: [
      'The server joins your `doc` onto a base directory. What does `../` do to a path?',
      'Walk up out of the docs folder to reach the staff file.',
      '`curl "http://localhost:8080/read?doc=../staff_flag"`.',
    ],
  },
  // ---------------- reversing
  {
    id: 'rev-pass', cat: 'reversing', title: 'Service Code', value: 100,
    story: 'The password is in the binary. It is always in the binary.',
    prompt: '`reversing/rev-keycheck` prints the flag if you give it the right service code. The code looks like `svc-NNNN`.',
    cmds: ['strings', 'grep -E', './rev-keycheck'],
    hints: [
      '`strings` prints the readable text baked into a binary.',
      '`strings reversing/rev-keycheck | grep -E "svc-[0-9]+"`, then run `./reversing/rev-keycheck <code>`.',
    ],
  },
  {
    id: 'rev-xor', cat: 'reversing', title: 'Section .flagchk', value: 200,
    story: 'It stores the answer, XORed, and compares against your guess. So do the comparison yourself, backwards.',
    prompt: '`reversing/rev-crackme` compares your input against bytes in a custom section called `.flagchk`. Each stored byte is `(correct char) XOR 0x3c`. The passphrase is the flag.',
    cmds: ['objdump -s -j', 'xxd', 'python3'],
    hints: [
      'You can dump just one section of an ELF file with objdump.',
      '`objdump -s -j .flagchk reversing/rev-crackme` prints the stored bytes as hex.',
      'XOR each stored byte with `0x3c` to recover the passphrase. Feeding it back into the binary should print `ACCESS GRANTED`.',
    ],
  },
  // ---------------- pwn
  {
    id: 'pwn-logic', cat: 'pwn', title: 'Overdraft', value: 200,
    story: 'A withdrawal limit is not a deposit limit.',
    prompt: 'The credit vault on `localhost:9001` lets you `WITHDRAW` up to 100 at a time, and `BUY` clearance for 1000 credits you start without. The flag is the clearance.',
    cmds: ['nc', 'bash'],
    hints: [
      'The service caps how much you can withdraw, but it never checks the number is positive.',
      'A negative withdrawal adds to your balance. Withdraw a big negative number, then BUY.',
      '`printf "WITHDRAW -2000\\nBUY\\nQUIT\\n" | nc localhost 9001`.',
    ],
  },
  {
    id: 'pwn-overflow', cat: 'pwn', title: 'Off by Many', value: 300,
    story: 'Thirty-two bytes of buffer, no one counting. Right behind it: the thing that says you are allowed.',
    prompt: '`pwn/pwn-console` reads your access code into a 32-byte buffer with no bounds check. An `authed` value sits right after it, starting at 0. Make it nonzero.',
    cmds: ['python3', 'printf', './pwn-console'],
    hints: [
      'Write past the end of the 32-byte buffer and your bytes land on `authed`.',
      'Send more than 32 bytes. Anything past byte 32 overwrites the `authed` value next to the buffer.',
      '`printf "A%.0s" $(seq 1 48) | ./pwn/pwn-console`.',
    ],
  },
  // ---------------- misc
  {
    id: 'misc-encode', cat: 'misc', title: 'Pass the Parcel', value: 100,
    story: 'Three wrappers, no lock. Encoding is not encryption.',
    prompt: '`misc/message.txt` was ROT13, then base32, then base64 — in that order. Unwrap it.',
    cmds: ['base64 -d', 'base32 -d', 'tr'],
    hints: [
      'Undo the layers in reverse: base64 first, then base32, then ROT13.',
      '`base64 -d misc/message.txt | base32 -d` gets you to the ROT13 text.',
      'ROT13 in `tr`: `tr "A-Za-z" "N-ZA-Mn-za-m"`.',
    ],
  },
  {
    id: 'crypto-affine', cat: 'crypto', title: 'Affine', value: 200,
    story: 'A multiply and an add, mod 26. Two unknowns, a few hundred guesses.',
    prompt: '`crypto/affine.txt` is an affine cipher on letters: `E(x) = (a·x + b) mod 26`, with `a` coprime to 26. Digits, braces and `_` pass through.',
    cmds: ['python3', 'cat'],
    hints: [
      'Only 12 valid values of `a` (coprime with 26) and 26 of `b` — 312 combinations. Brute-force them all.',
      'For each `(a, b)`, decrypt with `D(y) = a⁻¹·(y − b) mod 26` and keep the one that starts with `BREACH{`.',
      'Or use the crib: `B→` first letter and `R→` second letter give you two equations to solve for `a` and `b`.',
    ],
  },
  {
    id: 'for-hexrev', cat: 'forensics', title: 'Hex and Back', value: 100,
    story: 'Somebody dumped the file to hex. Hex goes both ways.',
    prompt: '`forensics/dump.hex` is a hex dump of a small file. Turn it back into the file.',
    cmds: ['xxd -r', 'cat'],
    hints: [
      'The tool that makes a hex dump can also undo one.',
      '`xxd -r dump.hex` reconstructs the original bytes.',
    ],
  },
  {
    id: 'rev-gate', cat: 'reversing', title: 'Unlock Code', value: 300,
    story: 'One multiply, one add, one comparison. Arithmetic runs backwards.',
    prompt: '`reversing/rev-gate` unlocks when `code·1337 + 7919` equals a target stored in the ELF section `.mathval` (8-byte little-endian). Invert it to find the code.',
    cmds: ['objdump -s -j', 'python3', './rev-gate'],
    hints: [
      'Dump the target: `objdump -s -j .mathval reversing/rev-gate` gives 8 bytes, little-endian.',
      'Parse those bytes as an integer `M` (reverse the byte order), then `code = (M − 7919) / 1337`.',
      'Feed that number into `./reversing/rev-gate` on stdin and it prints the flag.',
    ],
  },
  {
    id: 'misc-bf', cat: 'misc', title: 'Esoteric', value: 300,
    story: 'Eight instructions, one cell, infinite patience.',
    prompt: '`misc/program.bf` is a Brainfuck program. Run it; it prints the flag.',
    cmds: ['python3', 'cat'],
    hints: [
      'Brainfuck has 8 commands; this program only uses `+`, `-` and `.` on a single cell.',
      'Write a tiny interpreter: keep one byte, `+`/`-` adjust it (mod 256), `.` appends `chr(cell)` to the output.',
      'In python: `c=0;o=""`, then for each char: `if ch=="+":c=(c+1)%256` / `elif ch=="-":c=(c-1)%256` / `elif ch==".":o+=chr(c)`. Print `o` at the end.',
    ],
  },
  {
    id: 'misc-jq', cat: 'misc', title: 'Needle, JSON', value: 200,
    story: 'Five hundred accounts. One is a live root with a real token. jq eats this for breakfast.',
    prompt: '`misc/users.json` has 500 accounts. Exactly one is `role: "root"`, `active: true`, with a non-null `token`. That token is the flag.',
    cmds: ['jq', 'cat'],
    hints: [
      '`jq` can filter a list with `select(...)` on multiple conditions at once.',
      '`jq -r \'.users[] | select(.role=="root" and .active and .token!=null) | .token\' misc/users.json`.',
    ],
  },
];

export const ctfValue = (id) => CTF.find((c) => c.id === id)?.value ?? 0;
