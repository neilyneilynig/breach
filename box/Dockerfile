# NOVA-9 :: the box every BREACH level lives on.
FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev && rm -rf /var/lib/apt/lists/*
COPY src/ /src/
RUN cd /src \
 && gcc -O2 -Wall -o badge runas.c \
 && gcc -O2 -Wall -DCUR='"22"' -DNXT='"23"' -o callback callback.c \
 && gcc -O2 -Wall -o nova-diag diag.c

FROM debian:bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8
# slim images strip man pages; put them back so `man` works in the game
RUN grep -rl path-exclude /etc/dpkg/dpkg.cfg.d/ | xargs -r rm -f \
 && apt-get update \
 && apt-get install -y --no-install-recommends \
      openssh-server openssh-client cron netcat-openbsd ncat nmap openssl socat python3 git \
      vim-tiny nano less file bzip2 xz-utils xxd bsdextrautils procps iproute2 psmisc \
      man-db manpages tmux bc jq tree binutils gcc libc6-dev curl zip unzip \
 && apt-get install -y --reinstall --no-install-recommends coreutils findutils grep sed tar gzip bash util-linux \
 && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 10999 ghost && useradd -r -M -u 10999 -g ghost -d /nonexistent -s /usr/sbin/nologin ghost \
 && for i in $(seq 0 30); do \
      groupadd -g $((11000+i)) lvl$i && useradd -M -u $((11000+i)) -g lvl$i -d /home/lvl$i -s /bin/bash lvl$i; \
    done \
 && groupadd -g 10500 ctf && useradd -M -u 10500 -g ctf -d /home/ctf -s /bin/bash ctf

COPY nova/ /opt/nova/
COPY --from=build /src/badge /src/callback /src/nova-diag /opt/nova/bin/
RUN set -e \
 && install -m 755 /opt/nova/novaterm /usr/local/bin/novaterm \
 && install -D -m 755 /opt/nova/nova-uplink /usr/local/lib/nova/nova-uplink \
 && install -D -m 644 /opt/nova/manual.txt /usr/share/nova/manual.txt \
 && install -m 644 /opt/nova/sshd.conf /etc/ssh/sshd_config.d/nova.conf \
 && install -m 644 /opt/nova/profile.sh /etc/profile.d/nova.sh \
 && cat /opt/nova/bashrc.sh >> /etc/bash.bashrc \
 && install -m 644 /opt/nova/motd /etc/motd \
 && rm -f /etc/update-motd.d/* \
 && usermod -s /usr/local/bin/novaterm lvl28 \
 && sed -i -E 's/^session\s+required\s+pam_loginuid.so/session optional pam_loginuid.so/' /etc/pam.d/cron /etc/pam.d/sshd \
 && printf 'LANG=C.UTF-8\n' > /etc/default/locale \
 && printf '[safe]\n\tdirectory = *\n[init]\n\tdefaultBranch = main\n' > /etc/gitconfig \
 && mkdir -p /run/sshd && ssh-keygen -A \
 && for k in /etc/ssh/ssh_host_*_key.pub; do echo "localhost,127.0.0.1 $(cut -d' ' -f1,2 $k)"; done > /etc/ssh/ssh_known_hosts \
 && openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=nova9 \
      -keyout /opt/nova/tls.key -out /opt/nova/tls.crt 2>/dev/null \
 && chmod 755 /opt/nova/entrypoint.sh /opt/nova/login /opt/nova/logout \
 && chmod -R go-rwx /opt/nova

ENTRYPOINT ["/opt/nova/entrypoint.sh"]
