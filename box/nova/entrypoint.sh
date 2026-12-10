#!/bin/bash
# NOVA-9 boot: generate levels, start services, signal ready.
umask 022
rm -f /run/nova/ready
mkdir -p /run/nova/sess /var/log/nova /run/sshd
chmod 1733 /tmp

echo "[nova] generating levels"
if ! python3 /opt/nova/setup.py; then
  echo "[nova] level generation FAILED"; touch /run/nova/failed; exec sleep infinity
fi
echo "[nova] generating CTF bay"
if ! python3 /opt/nova/ctf.py; then
  echo "[nova] CTF generation FAILED"; touch /run/nova/failed; exec sleep infinity
fi

echo "[nova] starting services"
/usr/sbin/sshd -E /var/log/nova/sshd.log
cron
( while true; do python3 /opt/nova/daemons.py >>/var/log/nova/daemons.log 2>&1; sleep 1; done ) &
( while true; do python3 /opt/nova/ctf_web.py >>/var/log/nova/ctfweb.log 2>&1; sleep 1; done ) &

# level 17: a lvl17 process holds the (deleted) lvl18 key file open
( while true; do
    f=/var/lib/nova/uplink/cache
    install -m 400 -o lvl17 -g lvl17 /etc/breach_pass/lvl18 "$f"
    ( exec 3<"$f"; rm -f "$f"; exec setpriv --reuid=lvl17 --regid=lvl17 --init-groups /usr/local/lib/nova/nova-uplink )
    sleep 1
  done ) &

# prime the cron levels so nobody waits a minute on a fresh boot
runuser -u lvl24 -- /usr/local/bin/nova-clock-24 >/dev/null 2>&1
runuser -u lvl25 -- /usr/local/bin/nova-clock-25 >/dev/null 2>&1

for _ in $(seq 100); do [ -S /run/nova/vault.sock ] && break; sleep 0.1; done
for _ in $(seq 100); do curl -s -o /dev/null http://127.0.0.1:8080/ && break; sleep 0.1; done
touch /run/nova/ready
echo "[nova] ready"
exec sleep infinity
