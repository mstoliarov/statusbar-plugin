#!/usr/bin/env node
// statusline.js — renders Claude Code status bar
// Receives JSON via stdin from Claude Code statusLine API

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const PLUGIN_ROOT = path.join(__dirname, '..');
const STATE_PATH = path.join(PLUGIN_ROOT, 'state.json');
const CONFIG_PATH = path.join(PLUGIN_ROOT, 'config.json');
const RAM_CACHE_PATH = path.join(PLUGIN_ROOT, '.ram_cache.json');

// --- ANSI colors ---
const R  = '\x1b[0m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';
const CYAN   = '\x1b[36m';
const GREEN  = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED    = '\x1b[31m';
const MAGENTA= '\x1b[35m';
const BLUE   = '\x1b[34m';

// --- Helpers ---
function makeBar(pct, width = 10) {
  const filled = Math.min(Math.round(pct * width / 100), width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function pctColor(pct) {
  if (pct >= 80) return RED;
  if (pct >= 50) return YELLOW;
  return GREEN;
}

function fmtNum(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return Math.round(n / 1e3) + 'k';
  return String(n);
}

// --- RAM (system + Claude process) with 30s cache ---
function getRam(claudePid) {
  // Check cache
  try {
    if (fs.existsSync(RAM_CACHE_PATH)) {
      const cache = JSON.parse(fs.readFileSync(RAM_CACHE_PATH, 'utf8'));
      if (Date.now() - cache.ts < 30000) return cache;
    }
  } catch (e) {}

  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;
  const ramPct = Math.round(usedBytes * 100 / totalBytes);
  const ramUsedGB = (usedBytes / 1073741824).toFixed(1);
  const ramTotalGB = Math.round(totalBytes / 1073741824);

  let claudeMB = 0;
  try {
    if (process.platform === 'win32') {
      // tasklist is fast — no PowerShell startup needed
      const out = execSync(
        `tasklist /FI "PID eq ${claudePid}" /FO CSV /NH 2>nul`,
        { encoding: 'utf8', timeout: 3000 }
      );
      const match = out.match(/"[\d,]+ K"/);
      if (match) {
        claudeMB = Math.round(parseInt(match[0].replace(/[",\sK]/g, '')) / 1024);
      }
    } else if (fs.existsSync(`/proc/${claudePid}/status`)) {
      const status = fs.readFileSync(`/proc/${claudePid}/status`, 'utf8');
      const m = status.match(/VmRSS:\s+(\d+)/);
      if (m) claudeMB = Math.round(parseInt(m[1]) / 1024);
    }
  } catch (e) {}

  const result = { ts: Date.now(), ramPct, ramUsedGB, ramTotalGB, claudeMB };
  try { fs.writeFileSync(RAM_CACHE_PATH, JSON.stringify(result)); } catch (e) {}
  return result;
}

// --- Config ---
function loadConfig() {
  const defaults = {
    model: true, context: true, daily_limit: true, weekly_limit: true,
    tokens: true, cost: true, requests: true, lines: true,
    claude_ram: true, ram: true
  };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return { ...defaults, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).show };
    }
  } catch (e) {}
  return defaults;
}

// --- Git ---
function getGit(cwd) {
  try {
    const branch = execSync(`git -C "${cwd}" symbolic-ref --short HEAD 2>/dev/null || git -C "${cwd}" rev-parse --short HEAD 2>/dev/null`, {
      encoding: 'utf8', timeout: 3000
    }).trim();
    const dirty = execSync(`git -C "${cwd}" status --porcelain 2>/dev/null`, {
      encoding: 'utf8', timeout: 3000
    }).trim();
    return { branch, dirty: dirty.length > 0 };
  } catch (e) {
    return { branch: '', dirty: false };
  }
}

// --- Main ---
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => raw += d);
process.stdin.on('end', () => {
  let data = {};
  try { data = JSON.parse(raw); } catch (e) {}

  const config = loadConfig();

  // Parse fields from JSON
  const cwd = data?.workspace?.current_dir || data?.cwd || process.cwd();
  const folder = path.basename(cwd);
  const modelName = (data?.model?.display_name || '').replace(/Claude\s*/i, '').replace(/\s*\(.*\)/, '');
  const usedPct = Math.round(data?.context_window?.used_percentage || 0);
  const ctxSize = fmtNum(data?.context_window?.context_window_size || 200000);
  const tokIn = data?.context_window?.total_input_tokens || 0;
  const tokOut = data?.context_window?.total_output_tokens || 0;
  const usage5h = Math.round(data?.rate_limits?.five_hour?.used_percentage || 0);
  const usage7d = Math.round(data?.rate_limits?.seven_day?.used_percentage || 0);
  const cost = (data?.cost?.total_cost_usd || 0).toFixed(2);
  const linesAdded = data?.cost?.total_lines_added || 0;
  const linesRemoved = data?.cost?.total_lines_removed || 0;

  // State
  let requests = 0;
  let claudePid = process.ppid;
  try {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    requests = state.requests_count || 0;
    claudePid = state.claude_pid || process.ppid;

    // Save live token counts for stop.js
    if (tokIn > 0 || tokOut > 0) {
      state.tokens = { input: tokIn, output: tokOut };
      fs.writeFileSync(STATE_PATH, JSON.stringify(state));
    }
  } catch (e) {}

  // RAM
  const ram = getRam(claudePid);

  // Git
  const git = getGit(cwd);

  // --- Build segments ---
  const SEP = `${DIM} │ ${R}`;
  const segments = [];

  // Folder + git (always shown)
  let folderSeg = `${BOLD}${CYAN}${folder}${R}`;
  if (git.branch) {
    const gitColor = git.dirty ? YELLOW : GREEN;
    folderSeg += ` ${gitColor}[${git.branch}${git.dirty ? '*' : ''}]${R}`;
  }
  segments.push(folderSeg);

  if (config.model && modelName)
    segments.push(`${MAGENTA}${modelName}${R}`);

  if (config.context)
    segments.push(`${DIM}ctx${R} ${pctColor(usedPct)}${makeBar(usedPct)} ${usedPct}% / ${ctxSize}${R}`);

  if (config.daily_limit)
    segments.push(`${DIM}usage/d${R} ${BLUE}${makeBar(usage5h)} ${usage5h}%${R}`);

  if (config.weekly_limit)
    segments.push(`${DIM}usage/w${R} ${BLUE}${makeBar(usage7d)} ${usage7d}%${R}`);

  if (config.tokens)
    segments.push(`${DIM}tok${R} ${CYAN}${fmtNum(tokIn + tokOut)}${R}`);

  if (config.cost)
    segments.push(`${DIM}$${cost}${R}`);

  if (config.requests)
    segments.push(`${BLUE}🔧 ${requests} req${R}`);

  if (config.lines)
    segments.push(`${DIM}📝${R} ${GREEN}+${linesAdded}${R}/${RED}-${linesRemoved}${R}`);

  if (config.claude_ram && ram.claudeMB > 0)
    segments.push(`${pctColor(ram.ramPct)}mem: ${ram.claudeMB} MB${R}`);

  if (config.ram && ram.ramPct > 0)
    segments.push(`${DIM}ram${R} ${pctColor(ram.ramPct)}${makeBar(ram.ramPct)} ${ram.ramUsedGB}/${ram.ramTotalGB}G${R}`);

  process.stdout.write('\n\n' + segments.join(SEP));
});
