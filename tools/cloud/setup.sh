#!/bin/bash
# Gets what `mise run check` needs in a cloud session of an agent, or on another Linux computer that reaches only npm, nodejs.org and Ubuntu's packages: bash tools/cloud/setup.sh
# There, mise's own site and the list of pnpm's releases on GitHub can be out of reach. So both come from npm, where their makers publish them too.
set -euo pipefail
cd "$(dirname "$0")/../.."

command -v mise > /dev/null || npm install --global --no-fund --no-audit @jdxcode/mise
mise trust --quiet
mise install node

wanted=$(sed -n 's/^pnpm = "\(.*\)"$/\1/p' mise.toml)
if ! mise where "pnpm@$wanted" > /dev/null 2>&1; then
  at="$HOME/.local/share/pnpm-from-npm"
  npm install --global --no-fund --no-audit --prefix "$at" "pnpm@$wanted"
  mise link --force "pnpm@$("$at/bin/pnpm" --version)" "$at"
fi

# Without these, the tests of the app's Windows and Linux code are left out. The same ones as in .github/workflows/check.yml
if [ "$(id -u)" = 0 ] && command -v apt-get > /dev/null && ! { command -v wine && command -v pulseaudio; } > /dev/null; then
  { apt-get update -q && apt-get install -qy --no-install-recommends g++-mingw-w64-x86-64-posix wine wine64 xvfb xauth libjavascriptcoregtk-4.1-0 pulseaudio; } > /dev/null || echo "The tests of the app's Windows and Linux code will be left out: what they need could not be installed."
fi

mise exec -- pnpm install --frozen-lockfile
echo "Ready. Now: mise run check"
