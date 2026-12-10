# NOVA-9 login line
export LANG=C.UTF-8
if [ -t 1 ] && [ "$(id -u)" -ge 11000 ] 2>/dev/null; then
  printf '\033[38;5;240m── NOVA-9 ── you are \033[38;5;51m%s\033[38;5;240m ── scratch space: \033[0mmktemp -d\033[38;5;240m ──\033[0m\n' "$(id -un)"
fi
