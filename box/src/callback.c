// callback :: connects to a local port, reads a line, and if it is the
// lvl CUR password, sends back the lvl NXT password. setuid lvlNXT. Level 22.
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static int slurp(const char *path, char *buf, size_t n) {
    FILE *f = fopen(path, "r");
    if (!f) return -1;
    if (!fgets(buf, (int)n, f)) { fclose(f); return -1; }
    fclose(f);
    buf[strcspn(buf, "\r\n")] = 0;
    return 0;
}

int main(int argc, char **argv) {
    if (argc != 2) {
        printf("callback :: NOVA-9 handshake relay\n");
        printf("usage: %s <port>\n", argv[0]);
        printf("  connects to 127.0.0.1:<port>, reads one line, and if that line is the\n");
        printf("  lvl" CUR " password, sends the lvl" NXT " password back over the connection.\n");
        return 1;
    }
    int port = atoi(argv[1]);
    if (port <= 0 || port > 65535) { fprintf(stderr, "callback: bad port\n"); return 1; }

    char cur[128], nxt[128];
    if (slurp("/etc/breach_pass/lvl" CUR, cur, sizeof cur) || slurp("/etc/breach_pass/lvl" NXT, nxt, sizeof nxt)) {
        fprintf(stderr, "callback: key store unavailable\n");
        return 1;
    }

    int s = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(port) };
    inet_pton(AF_INET, "127.0.0.1", &a.sin_addr);
    if (connect(s, (struct sockaddr *)&a, sizeof a) != 0) {
        perror("callback: connect");
        return 1;
    }
    printf("[callback] connected to 127.0.0.1:%d, waiting for a password...\n", port);
    fflush(stdout);

    alarm(60);
    char line[256];
    size_t i = 0;
    char c;
    while (i < sizeof line - 1 && read(s, &c, 1) == 1 && c != '\n') line[i++] = c;
    line[i] = 0;
    line[strcspn(line, "\r")] = 0;

    printf("[callback] received: %s\n", line);
    if (strcmp(line, cur) == 0) {
        printf("[callback] that is the lvl" CUR " password. sending the lvl" NXT " password back.\n");
        dprintf(s, "%s\n", nxt);
    } else {
        printf("[callback] wrong password. sending nothing useful.\n");
        dprintf(s, "nope\n");
    }
    close(s);
    return 0;
}
