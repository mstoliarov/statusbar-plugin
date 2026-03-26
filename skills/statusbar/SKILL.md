---
name: statusbar
description: Configure the Claude Code status bar — toggle elements on/off, enable/disable the entire bar
argument-hint: [on|off|all on|all off|<element> on|off|<number(s)>]
allowed-tools: Read, Edit, Bash
---

Read the status bar config from `${CLAUDE_PLUGIN_ROOT}/config.json` and show the user a clear overview.

## Default config structure
```json
{"show":{"model":true,"context":true,"daily_limit":true,"weekly_limit":true,"tokens":true,"cost":true,"requests":true,"lines":true,"claude_ram":true,"ram":true}}
```

## Display format

Show a table like this:

```
AI Status Bar Configuration
===========================
 #  Element      Status
 1  model        ON
 2  context      ON
 3  daily_limit  ON
 4  weekly_limit ON
 5  tokens       ON
 6  cost         ON
 7  requests     ON
 8  lines        ON
 9  claude_ram   ON
10  ram          ON
```

Also show whether the status bar itself is active (check if `.statusLine` exists in `~/.claude/settings.json`).

## Handling arguments

- **No arguments**: Show the table and ask "What would you like to change?"
- **`on` / `off`**: Toggle entire status bar — add/remove `.statusLine` from `~/.claude/settings.json`
- **`<element> on/off`**: Set specific element (e.g. `ram off`)
- **`all on` / `all off`**: Set all elements at once
- **Number(s)**: Toggle elements by their number in the table (e.g. `3 9` toggles daily_limit and claude_ram)

After any change, write the updated config and show the refreshed table.

## Important
- If `config.json` doesn't exist, create it with all elements set to `true`
- Preserve JSON formatting
- For `on`/`off` (full toggle), modify `~/.claude/settings.json` `.statusLine` field
