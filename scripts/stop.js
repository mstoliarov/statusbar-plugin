#!/usr/bin/env node
// Stop hook — accumulates daily/weekly token usage

const fs = require('fs');
const path = require('path');

const STATE_PATH = path.join(__dirname, '..', 'state.json');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => raw += d);
process.stdin.on('end', () => {
  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch (e) { process.exit(0); }

  const tokIn = state.tokens?.input || 0;
  const tokOut = state.tokens?.output || 0;
  const total = tokIn + tokOut;
  if (total === 0) process.exit(0);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  // Week start (Monday)
  const day = now.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  const weekStart = monday.toISOString().slice(0, 10);

  const usage = state.usage || {};

  // Daily
  if (usage.today === today) {
    usage.today_tokens = (usage.today_tokens || 0) + total;
  } else {
    usage.today = today;
    usage.today_tokens = total;
  }

  // Weekly
  if (usage.week_start === weekStart) {
    usage.week_tokens = (usage.week_tokens || 0) + total;
  } else {
    usage.week_start = weekStart;
    usage.week_tokens = total;
  }

  state.usage = usage;

  try {
    fs.writeFileSync(STATE_PATH, JSON.stringify(state));
  } catch (e) {}
});
