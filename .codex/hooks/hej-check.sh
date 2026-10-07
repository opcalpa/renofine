#!/bin/bash
# Hook: injicerar hej/hello-startrutinen. Rutintexten bor i hej-routine.txt (redigera den, inte
# det här skriptet). Steg 0 tillagt 2026-08-24: surfar .claude/NASTA-UPP.md om den finns.
# OBS: läs ALDRIG in rutintexten via heredoc inuti $( ) — bash 3.2 på macOS tolkar då parenteser
# i texten som kod och skriptet dör med "syntax error near unexpected token". Därför separat fil.
set -u
DIR="$(dirname "$0")"
input=$(cat)
prompt=$(echo "$input" | jq -r '.prompt // .user_prompt // .message // empty' 2>/dev/null)

if echo "$prompt" | grep -qiE '^(hej|hello)[!. ]*$'; then
  ROUTINE=$(cat "$DIR/hej-routine.txt")
  if [ -f ".claude/NASTA-UPP.md" ]; then
    ROUTINE=$(printf '%s\n\n%s' "$(cat "$DIR/hej-steg0.txt")" "$ROUTINE")
  fi
  jq -n --arg ctx "$ROUTINE" '{hookSpecificOutput:{hookEventName:"UserPromptSubmit",additionalContext:$ctx}}'
fi
