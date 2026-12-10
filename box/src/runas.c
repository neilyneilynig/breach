// badge :: runs one command as the binary's owner (setuid). Level 21.
#include <pwd.h>
#include <stdio.h>
#include <unistd.h>

int main(int argc, char **argv) {
    uid_t e = geteuid();
    struct passwd *p = getpwuid(e);
    if (argc < 2) {
        printf("badge :: NOVA-9 delegated access token\n");
        printf("usage: %s <command> [args...]\n", argv[0]);
        printf("  runs <command> as %s\n", p ? p->pw_name : "?");
        return 1;
    }
    if (setreuid(e, e) != 0) { perror("badge: setreuid"); return 1; }
    execvp(argv[1], argv + 1);
    perror("badge: exec");
    return 127;
}
