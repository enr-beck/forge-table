#!/usr/bin/env bash
# Installs the Forge modules the gateway needs (forge-core, forge-game, forge-ai, forge-gui
# and the parent POM) into the local Maven repository (~/.m2). Run once, and again after
# updating the vendor/forge submodule.
set -euo pipefail
cd "$(dirname "$0")/../vendor/forge"
mvn -q -B -pl forge-gui -am install -DskipTests -Dcheckstyle.skip
echo "Forge modules installed: $(grep -m1 '<versionCode>' pom.xml | sed 's/.*<versionCode>\(.*\)<\/versionCode>.*/\1/')-SNAPSHOT"
