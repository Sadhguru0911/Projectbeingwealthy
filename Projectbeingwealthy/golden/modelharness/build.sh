#!/bin/sh
# Bundles the REAL src/model for a browser, so the IndexedDB adapter is checked
# against a real IndexedDB rather than a stand-in. Test-only.
cd "$(dirname "$0")/../.." || exit 1
NM=/home/claude/.npm-global/lib/node_modules
NODE_PATH=$NM $NM/tsx/node_modules/.bin/esbuild golden/modelharness/entry.js --bundle --format=iife --platform=browser --outfile=golden/modelharness/bundle.js --log-level=error
