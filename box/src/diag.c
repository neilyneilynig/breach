// nova-diag :: core diagnostics, setuid lvl30. Level 29.
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(void) {
    uid_t e = geteuid();
    setreuid(e, e);
    puts("NOVA-9 core diagnostics v1.0 (service account)");
    puts("---- uptime ----");
    fflush(stdout);
    return system("uptime") == 0 ? 0 : 1;
}
