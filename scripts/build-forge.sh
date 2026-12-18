#!/usr/bin/env bash
# Installs the Forge modules the gateway needs (forge-core, forge-game, forge-ai, forge-gui
# and the parent POM) into the local Maven repository (~/.m2). Run once, and again after
# updating the vendor/forge submodule.
set -euo pipefail
cd "$(dirname "$0")/../vendor/forge"

# The submodule is pinned to a release tag, whose POMs carry the literal version (e.g. 2.0.16).
# On a development commit the version is the placeholder ${revision} = <versionCode>-SNAPSHOT.
version="$(grep -m1 '<version>' pom.xml | sed 's/.*<version>\(.*\)<\/version>.*/\1/')"
if [ "$version" = '${revision}' ]; then
    version="$(grep -m1 '<versionCode>' pom.xml | sed 's/.*<versionCode>\(.*\)<\/versionCode>.*/\1/')-SNAPSHOT"
fi

mvn -q -B -pl forge-gui -am install -DskipTests -Dcheckstyle.skip

# Forge uses Maven's "CI-friendly" version placeholder ${revision}. The installed POMs keep
# it literally, so a project outside Forge's build cannot resolve forge-gui's parent.
# Replace the placeholder in the installed copies only (vendor/forge stays untouched).
repo="${FT_MAVEN_LOCAL_REPO:-$HOME/.m2/repository}"
for artifact in forge forge-core forge-game forge-ai forge-gui; do
    pom="$repo/forge/$artifact/$version/$artifact-$version.pom"
    if [ -f "$pom" ]; then
        sed -i.bak "s/\${revision}/$version/g" "$pom" && rm -f "$pom.bak"
    else
        echo "warning: $pom not found" >&2
    fi
done

echo "Forge modules installed: $version"
