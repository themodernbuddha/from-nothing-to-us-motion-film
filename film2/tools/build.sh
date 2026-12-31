#!/bin/bash
# Concatenate the scene files into scenes/all.js (run after every scene edit).
cd "$(dirname "$0")/../scenes" && cat s[0-9][0-9]*.js > all.js && echo "built scenes/all.js from $(ls s[0-9][0-9]*.js | wc -l) files"
