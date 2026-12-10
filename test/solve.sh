#!/bin/bash
# Plays every level inside the box with its intended solution, as the real
# level user, and checks the answer against /etc/breach_pass.
# usage: docker exec -i breach-box bash -s < test/solve.sh
pass=0; fail=0

as() { runuser -u "lvl$1" -- bash -c "cd /home/lvl$1 && $2" 2>/dev/null </dev/null; }

check() { # level  found
  local want; want=$(cat "/etc/breach_pass/lvl$(( $1 + 1 ))")
  if [ "$2" = "$want" ]; then pass=$((pass+1)); printf '  ok   %2d\n' "$1"
  else fail=$((fail+1)); printf '  FAIL %2d  got [%s]\n' "$1" "$2"; fi
}

check 0  "$(as 0 "awk '/lvl1 password/{print \$3}' README")"
check 1  "$(as 1 'cat ./--help')"
check 2  "$(as 2 "cat \"the key is in here (don't tell anyone).txt\"")"
check 3  "$(as 3 'cat archive/.../.shadow_key')"
check 4  "$(as 4 "file dump/* | grep text | cut -d: -f1 | xargs cat")"
check 5  "$(as 5 "find sectors -type f -size 1337c ! -executable -exec file {} + | grep text | cut -d: -f1 | xargs head -1 | awk '{print \$2}'")"
check 6  "$(as 6 "find / -user ghost -group lvl6 -size 38c 2>/dev/null | xargs cat | cut -d= -f2")"
check 7  "$(as 7 'find -L links -type f -readable -exec cat {} \;')"
check 8  "$(as 8 "grep NIGHTJAR intercepts.log | awk '{print \$NF}'")"
check 9  "$(as 9 'sort keys.txt | uniq -u')"
check 10 "$(as 10 "strings core.dump | grep -E '^>>>> [A-Za-z0-9]{32}\$' | awk '{print \$2}'")"
check 11 "$(as 11 "base64 -d transmission.b64 | awk '/lvl12 password/{print \$3}'")"
check 12 "$(as 12 "tr 'H-ZA-Gh-za-g' 'A-Za-z' < cipher.txt | awk '/lvl13 is/{print \$NF}'")"
check 13 "$(as 13 'dd if=signal.bin bs=1 skip=777777 count=32 2>/dev/null')"
check 14 "$(as 14 "awk -F, '\$4==\"OMEGA\" && \$5==\"ACTIVE\" {print \$6}' personnel.csv")"
check 15 "$(as 15 "d=\$(mktemp -d) && cd \$d && xxd -r ~/payload.hex | bzip2 -dc | gzip -dc | xz -dc | tar xO | bzip2 -dc | gzip -dc | tar xO | awk '{print \$3}'")"
check 16 "$(as 16 'ssh -i lvl17.key -o BatchMode=yes lvl17@localhost cat /etc/breach_pass/lvl17')"
check 17 "$(as 17 'p=$(pgrep -u lvl17 -f nova-uplink | head -1); cat /proc/$p/fd/3')"
check 18 "$(as 18 "printf 'AUTH %s\n' \"\$(cat /etc/breach_pass/lvl18)\" | nc -N -U /run/nova/vault.sock | awk '/lvl19 password/{print \$NF}'")"
check 19 "$(as 19 "p=\$(ss -tln | grep -oE '127.0.0.1:4[0-9]{4}' | cut -d: -f2); nc -N localhost \$p < /etc/breach_pass/lvl19 | awk '{print \$NF}'")"
check 20 "$(as 20 "for p in \$(ss -tln | grep -oE '127.0.0.1:31[0-9]{3}' | cut -d: -f2); do timeout 3 openssl s_client -connect localhost:\$p -quiet < /etc/breach_pass/lvl20 2>/dev/null; done | awk '/lvl21 password/{print \$NF}'")"
check 21 "$(as 21 './badge cat /etc/breach_pass/lvl22')"
check 22 "$(as 22 "d=\$(mktemp -d); nc -l -p 4455 < /etc/breach_pass/lvl22 > \$d/out & sleep 0.5; ./callback 4455 >/dev/null; sleep 0.5; cat \$d/out")"
check 23 "$(as 23 'cat $(grep -o "/tmp/\.k_[0-9a-f]*" /usr/local/bin/nova-clock-24)')"
check 24 "$(as 24 'cat /tmp/$(echo "nova vault lvl25" | md5sum | cut -d " " -f 1)')"
d=$(as 25 'd=$(mktemp -d); chmod 777 $d; printf "#!/bin/bash\ncat /etc/breach_pass/lvl26 > %s/out\n" $d > /var/spool/nova/drop/job.sh; chmod 755 /var/spool/nova/drop/job.sh; echo $d')
runuser -u lvl26 -- /usr/local/bin/nova-drop-26 >/dev/null 2>&1   # what cron does every minute
check 25 "$(cat "$d/out")"
check 26 "$(as 26 'p=$(cat /etc/breach_pass/lvl26); for i in $(seq -w 0 9999); do echo "$p $i"; done | nc -N localhost 30002 | awk "/lvl27 password/{print \$NF}"')"
check 27 "$(as 27 "d=\$(mktemp -d) && cd \$d && git clone -q /srv/git/blackbox.git b && cd b && for c in \$(git fsck --lost-found 2>/dev/null | awk '/commit/{print \$3}'); do git show \$c:handover.txt; done | awk '/lvl28 password/{print \$3}'")"
check 28 "$(printf '2\n!cat ~/.vault/key\n\nq\n3\n' | script -qc 'su -l lvl28' /dev/null | tr -d '\r' | grep -o 'lvl29 password: [A-Za-z0-9]*' | head -1 | awk '{print $3}')"
check 29 "$(as 29 "d=\$(mktemp -d); chmod 755 \$d; printf '#!/bin/sh\ncat /etc/breach_pass/lvl30\n' > \$d/uptime; chmod +x \$d/uptime; PATH=\$d:\$PATH ./nova-diag | tail -1")"

echo "--- isolation"
iso() { if runuser -u "lvl$1" -- bash -c "$2" >/dev/null 2>&1; then fail=$((fail+1)); echo "  LEAK lvl$1: $2"; else pass=$((pass+1)); echo "  ok   lvl$1 blocked: $2"; fi; }
iso 0 'cat /etc/breach_pass/lvl1'
iso 3 'cat /home/lvl5/sectors/*/*'
iso 5 'cat /proc/$(pgrep -u lvl17 -f nova-uplink | head -1)/fd/3'
iso 9 'ls /tmp/'
iso 12 'git -C /srv/git/blackbox.git log'
iso 27 'su lvl28 -s /bin/bash -c "cat ~/.vault/key" </dev/null'
iso 0 'cat /root/.breach_seed'
iso 0 'cat /opt/nova/setup.py'
echo "passed $pass, failed $fail"
[ $fail = 0 ]
