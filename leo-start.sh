#!/bin/bash
set -e

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

nvm use 22 || (nvm install 22 && nvm use 22)

echo "Using Node $(node -v)"
npx electron-rebuild -f -w better-sqlite3
npx electron .
