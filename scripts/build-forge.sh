#!/usr/bin/env bash
# Installs the Forge modules the gateway needs (forge-core, forge-game, forge-ai, forge-gui
# and the parent POM) into the local Maven repository (~/.m2). Run once, and again after
# updating the vendor/forge submodule. Skips the build if the modules of the same submodule
# commit are installed already (marker file in ~/.m2, e.g. from CI's Maven cache) and
# vendor/forge has no local changes; FT_FORGE_REBUILD=1 builds anyway.
# Needs Maven and JDK 17+ (found by itself in the usual places, see lib.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/lib.sh

# Cloned without --recurse-submodules: Git leaves the submodule's folder empty.
if [ ! -f vendor/forge/pom.xml ]; then
    echo "error: vendor/forge is empty, the Forge submodule is not loaded yet. Run this, then start again:" >&2
    echo "  cd \"$PWD\" && git submodule update --init --depth 1 vendor/forge" >&2
    exit 1
fi
cd vendor/forge

# The submodule is pinned to a release tag, whose POMs carry the literal version (e.g. 2.0.16).
# On a development commit the version is the placeholder ${revision} = <versionCode>-SNAPSHOT.
version="$(grep -m1 '<version>' pom.xml | sed 's/.*<version>\(.*\)<\/version>.*/\1/')"
if [ "$version" = '${revision}' ]; then
    version="$(grep -m1 '<versionCode>' pom.xml | sed 's/.*<versionCode>\(.*\)<\/versionCode>.*/\1/')-SNAPSHOT"
fi

repo="${FT_MAVEN_LOCAL_REPO:-$HOME/.m2/repository}"
marker="$repo/forge/.forge-table-built-from"
commit="$(git rev-parse HEAD)"
installed=yes
for artifact in forge forge-core forge-game forge-ai forge-gui; do
    [ -f "$repo/forge/$artifact/$version/$artifact-$version.pom" ] || installed=no
done
if [ "${FT_FORGE_REBUILD:-}" != 1 ] && [ "$installed" = yes ] && [ -z "$(git status --porcelain)" ] \
    && [ "$(cat "$marker" 2>/dev/null)" = "$commit" ]; then
    echo "Forge modules already installed: $version (commit ${commit:0:12}), build skipped"
    exit 0
fi

use_java_and_maven
if ! command -v mvn >/dev/null; then
    echo "error: Maven (mvn) not found on PATH. On macOS: brew install maven. Others: https://maven.apache.org/install.html" >&2
    exit 1
fi
mvn -q -B -pl forge-gui -am install -DskipTests -Dcheckstyle.skip

# Forge uses Maven's "CI-friendly" version placeholder ${revision}. The installed POMs keep
# it literally, so a project outside Forge's build cannot resolve forge-gui's parent.
# Replace the placeholder in the installed copies only (vendor/forge stays untouched).
for artifact in forge forge-core forge-game forge-ai forge-gui; do
    pom="$repo/forge/$artifact/$version/$artifact-$version.pom"
    if [ -f "$pom" ]; then
        sed -i.bak "s/\${revision}/$version/g" "$pom" && rm -f "$pom.bak"
    else
        echo "warning: $pom not found" >&2
    fi
done

# Only a clean submodule may be skipped next time: a local patch is not in the commit.
if [ -z "$(git status --porcelain)" ]; then
    echo "$commit" > "$marker"
else
    rm -f "$marker"
fi
echo "Forge modules installed: $version"
