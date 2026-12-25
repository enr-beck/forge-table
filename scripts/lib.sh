# Shared functions for build-forge.sh, dev.sh, host.sh and the skills check and browser-check. Not a program of its own: used with ". lib.sh".

# Major version of a java program, e.g. 17 (Java 8 reports "1.8" and gives 1); 0 if it does not run.
java_major() {
    local version
    version="$("$1" -version 2>&1 | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -1)" || true
    echo "${version:-0}"
}

# Puts a JDK 17+ and Maven first on PATH (for this script only). Looks at JAVA_HOME, then the usual
# install folders on Windows and macOS, then PATH; Maven on PATH, then ~/tools/apache-maven-*.
use_java_and_maven() {
    local home dir found=""
    for home in "${JAVA_HOME:-}" "/c/Program Files/BellSoft"/LibericaJDK-* \
            "/c/Program Files/Eclipse Adoptium"/jdk-* "/c/Program Files/Java"/jdk-* \
            "$(/usr/libexec/java_home -v 17 2>/dev/null)" \
            {/opt/homebrew,/usr/local}/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home; do
        [ -n "$home" ] || continue
        # Windows form (C:\...\) to Git Bash form (/c/...)
        if command -v cygpath >/dev/null; then home="$(cygpath -u "$home")"; fi
        home="${home%/}"
        if [ -x "$home/bin/java" ] && [ "$(java_major "$home/bin/java")" -ge 17 ]; then
            export JAVA_HOME="$home" PATH="$home/bin:$PATH"
            found=yes
            break
        fi
    done
    if [ -z "$found" ]; then
        if [ "$(java_major java)" -lt 17 ]; then
            echo "error: no JDK 17 or newer found. Install one or set JAVA_HOME." >&2
            exit 1
        fi
        unset JAVA_HOME # it points to nothing usable, and Maven would prefer it to the java on PATH
    fi
    if ! command -v mvn >/dev/null; then
        for dir in "$HOME"/tools/apache-maven-*/bin; do
            if [ -x "$dir/mvn" ]; then PATH="$dir:$PATH"; fi
        done
        export PATH
    fi
}

# How to install a program the scripts need: the Homebrew command on macOS, otherwise the download page.
install_hint() {
    local formula url
    case "$1" in
        mvn) formula=maven url=https://maven.apache.org/install.html ;;
        node | npm) formula=node url=https://nodejs.org/en/download ;;
        cloudflared) formula=cloudflared url=https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/ ;;
        *) echo "see planning/learnings.md"; return ;;
    esac
    if [ "$(uname -s)" = Darwin ]; then echo "install it with: brew install $formula"; else echo "install it from $url"; fi
}

# Stops with an error if any of the given programs is missing; names all of them, each with how to install it.
require_tools() {
    local tool missing=""
    for tool in "$@"; do
        command -v "$tool" >/dev/null && continue
        echo "error: '$tool' not found on PATH; $(install_hint "$tool")" >&2
        missing=yes
    done
    [ -z "$missing" ] || exit 1
}

# Stops with an error if something already answers on the port.
require_free_port() {
    if curl -s -o /dev/null "http://localhost:$1/"; then
        echo "error: port $1 is already in use. Stop the other program first (docs/hosting.md, Troubleshooting)." >&2
        exit 1
    fi
}

# Number of CPU cores for the skill check; macOS has no nproc.
if ! command -v nproc >/dev/null && command -v sysctl >/dev/null; then
    nproc() { sysctl -n hw.ncpu; }
fi

# The process ids of everything the given process started, directly or not (macOS, Linux; Git Bash has no pgrep).
descendants() {
    local child
    for child in $(pgrep -P "$1" 2>/dev/null); do
        echo "$child"
        descendants "$child"
    done
}

# Stops a background process of the calling script with everything it started.
stop_tree() {
    local child
    [ -n "$1" ] || return 0
    if [ -r "/proc/$1/winpid" ] && command -v taskkill >/dev/null; then
        taskkill //F //T //PID "$(cat "/proc/$1/winpid")" >/dev/null 2>&1 || true
    fi
    # List them before the first kill: afterwards they no longer belong to this process.
    for child in $(descendants "$1") "$1"; do
        kill "$child" 2>/dev/null || true
    done
}

# On Windows, stopping Maven leaves the gateway's own java.exe running (planning/learnings.md), so
# whatever still listens on the port is stopped too. Only for a port this script itself has taken
# (require_free_port before).
stop_port() {
    command -v powershell >/dev/null || return 0
    powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort $1 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force }" >/dev/null 2>&1 || true
}

# Copies what the gateway needs to build and run into <dir>, without target/. For builds next to a running
# gateway: that one runs from apps/gateway/target/classes, which a build in place would replace under it.
copy_gateway() {
    local repo="$1" dir="$2"
    mkdir -p "$dir/apps/gateway" "$dir/packages/protocol/src"
    cp -rp "$repo/apps/gateway/src" "$repo/apps/gateway/pom.xml" "$dir/apps/gateway/"
    cp -rp "$repo/packages/protocol/src" "$repo/packages/protocol/fixtures" "$dir/packages/protocol/"
    cp -rp "$repo/decks" "$repo/.env.example" "$dir/"
}

# An absolute path in the form Java and Node understand (C:/... on Windows).
native_path() {
    if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi
}
