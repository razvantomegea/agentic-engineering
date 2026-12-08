#!/usr/bin/env node
// Agent guard: a Claude Code PreToolUse hook for Bash, Read, Edit and Write.
// Reads the hook JSON on stdin. Exit 0 allows the call; exit 2 blocks it and
// the reason on stderr goes back to the agent. Patterns live in
// guard.config.json next to this file so a repo can tune them.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ADVICE = 'Fix the root cause, or ask the human.';

export function loadConfig(file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'guard.config.json')) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Paths are compared as forward-slash, lower-case strings so Windows and
// POSIX inputs behave the same on any host.
function normalize(p) {
  let s = p.replace(/\\/g, '/');
  if (/^[a-zA-Z]:/.test(s)) s = s[0].toLowerCase() + s.slice(1);
  return path.posix.normalize(s).replace(/\/+$/, '') || '/';
}

function isAbsolute(p) {
  return /^(?:[a-zA-Z]:)?[\\/]/.test(p);
}

function resolveFrom(base, p) {
  return normalize(isAbsolute(p) ? p : `${normalize(base)}/${p}`);
}

function isInside(child, parent) {
  const c = child.toLowerCase();
  const pr = parent.toLowerCase();
  return c === pr || c.startsWith(`${pr}/`);
}

function relativeToRoot(root, file) {
  const abs = resolveFrom(root, file);
  const r = normalize(root);
  return isInside(abs, r) ? abs.slice(r.length).replace(/^\//, '') : null;
}

function globToRegExp(glob) {
  const body = glob
    .split('**')
    .map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]'))
    .join('.*');
  return new RegExp(`^${body.replace(/^\.\*\//, '(?:.*/)?')}$`, 'i');
}

// Minimal shell tokenizer: splits on whitespace, honours quotes, and starts a
// new segment at ; & | and newlines.
function segments(command) {
  const out = [[]];
  let token = '';
  let quote = null;
  let hasToken = false;
  const push = () => {
    if (hasToken) out[out.length - 1].push(token);
    token = '';
    hasToken = false;
  };
  for (const ch of command) {
    if (quote) {
      if (ch === quote) quote = null;
      else token += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (/\s/.test(ch) && ch !== '\n') {
      push();
    } else if (ch === ';' || ch === '&' || ch === '|' || ch === '\n') {
      push();
      if (out[out.length - 1].length) out.push([]);
    } else {
      token += ch;
      hasToken = true;
    }
  }
  push();
  return out.filter((s) => s.length);
}

function deletionTargets(tokens) {
  const words = tokens[0] === 'sudo' ? tokens.slice(1) : tokens;
  const cmd = (words[0] || '').toLowerCase();
  if (cmd === 'rm') {
    const flags = words.filter((w) => w.startsWith('-'));
    const short = flags.filter((f) => !f.startsWith('--')).join('');
    const recursive = /[rR]/.test(short) || flags.includes('--recursive');
    const force = /f/.test(short) || flags.includes('--force');
    if (recursive && force) return words.slice(1).filter((w) => !w.startsWith('-'));
  }
  if (['remove-item', 'ri', 'rm', 'del', 'rd', 'rmdir'].includes(cmd)) {
    const lower = words.map((w) => w.toLowerCase());
    const has = (name) => lower.some((w) => w.startsWith('-') && name.startsWith(w) && w.length > 2);
    if (has('-recurse') && has('-force')) {
      const targets = [];
      for (let i = 1; i < words.length; i += 1) {
        if (lower[i] === '-path' || lower[i] === '-literalpath') targets.push(words[(i += 1)]);
        else if (!words[i].startsWith('-')) targets.push(words[i]);
      }
      return targets;
    }
  }
  return null;
}

// A glob segment stands in for one directory name, so `..` after a wildcard still
// resolves (`node_modules/*/../../src` → `src`, `dist/*` → `dist/x`).
function concreteTarget(target) {
  return target
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => (part.includes('*') || part.includes('?') || part.includes('[') ? 'x' : part))
    .join('/');
}

function deletionAllowed(target, { root, cwd, config }) {
  // Variables and home shortcuts can't be resolved statically: block them.
  if (!target || /[$~`%]/.test(target)) return false;
  const abs = resolveFrom(cwd, concreteTarget(target));
  const r = normalize(root);
  const tmp = normalize(os.tmpdir());
  // Source inside the project is never disposable, including when the repo
  // itself is checked out under the OS temp dir. The temp exception is only
  // for scratch paths outside that project.
  if (isInside(abs, r)) {
    if (abs.toLowerCase() === r.toLowerCase()) return false;
    return abs.slice(r.length + 1).split('/').some((part) => config.deletableDirs.includes(part));
  }
  return isInside(abs, tmp) && abs.toLowerCase() !== tmp.toLowerCase();
}

function checkShell(command, ctx) {
  const { config } = ctx;
  for (const rule of config.shell) {
    if (new RegExp(rule.pattern).test(command)) return { rule: rule.id, message: rule.message };
  }
  const flat = command.replace(/\s+/g, ' ');
  for (const m of config.migrationCommands) {
    if (flat.includes(m)) return { rule: 'migration', message: `Applying migrations (\`${m}\`) is a human action` };
  }
  for (const tokens of segments(command)) {
    const cmd = (tokens[0] || '').toLowerCase();
    if (['cat', 'type', 'less', 'more', 'head', 'tail', 'get-content', 'gc', 'bat'].includes(cmd)) {
      if (tokens.slice(1).some((t) => isSecretFile(t, config))) {
        return { rule: 'print-env', message: 'Printing env or key files exposes secrets' };
      }
    }
    const targets = deletionTargets(tokens);
    if (targets && (targets.length === 0 || !targets.every((t) => deletionAllowed(t, ctx)))) {
      return { rule: 'recursive-delete', message: `Recursive force delete is only allowed in ${config.deletableDirs.join(', ')} or the OS temp dir` };
    }
  }
  return null;
}

function isSecretFile(file, config) {
  const base = normalize(file).split('/').pop();
  return config.secretFiles.some((p) => new RegExp(p, 'i').test(base));
}

function addedLines(before, after) {
  const old = new Set((before || '').split(/\r?\n/));
  return (after || '').split(/\r?\n/).filter((line) => !old.has(line));
}

function checkWrite(input, toolName, { root, config }) {
  const file = input.file_path || '';
  const rel = relativeToRoot(root, file);
  if (rel !== null && config.protectedPaths.some((g) => globToRegExp(g).test(rel))) {
    return { rule: 'protected-path', message: `${rel} is a guardrail file; ask the human to change it` };
  }
  let before = '';
  let after = '';
  if (toolName === 'Write') {
    after = input.content || '';
    try {
      before = fs.readFileSync(isAbsolute(file) ? file : path.join(root, file), 'utf8');
    } catch {
      before = '';
    }
  } else {
    before = input.old_string || '';
    after = input.new_string || '';
  }
  for (const line of addedLines(before, after)) {
    for (const rule of config.suppressions) {
      if (new RegExp(rule.pattern).test(line)) {
        return { rule: `suppression:${rule.id}`, message: `${rule.message} (in ${rel ?? file})` };
      }
    }
  }
  return null;
}

export function evaluate(payload, { root, config }) {
  const toolName = payload.tool_name;
  const input = payload.tool_input || {};
  const cwd = payload.cwd || root;
  const ctx = { root, cwd, config };
  if (toolName === 'Bash') return checkShell(input.command || '', ctx);
  if (toolName === 'Read') {
    return isSecretFile(input.file_path || '', config)
      ? { rule: 'read-secret', message: 'Env and key files may hold secrets' }
      : null;
  }
  if (toolName === 'Edit' || toolName === 'Write') return checkWrite(input, toolName, ctx);
  return null;
}

function main() {
  let block;
  try {
    const payload = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
    const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
    block = evaluate(payload, { root, config: loadConfig() });
  } catch (err) {
    block = { rule: 'guard-error', message: `guard could not evaluate this call (${err.message})` };
  }
  if (block) {
    process.stderr.write(`Blocked by guard [${block.rule}]: ${block.message}. ${ADVICE}\n`);
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
