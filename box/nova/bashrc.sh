
# ---- NOVA-9 ----
if [ -n "$PS1" ]; then
  PS1='\[\e[38;5;51m\]\u\[\e[38;5;240m\]@\[\e[38;5;213m\]nova9\[\e[38;5;240m\]:\[\e[38;5;222m\]\w\[\e[0m\]\$ '
  alias ls='ls --color=auto' ll='ls -lah --color=auto' grep='grep --color=auto'
fi
