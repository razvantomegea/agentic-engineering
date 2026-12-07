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

// Paths are compared as forward-slash strings so Windows and POSIX inputs
// behave the same on any host; only drive-letter paths ignore case.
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
  const windows = /^[a-z]:/i.test(parent);
  const c = windows ? child.toLowerCase() : child;
  const pr = windows ? parent.toLowerCase() : parent;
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

const WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'exec', 'nohup', 'nice', 'time', 'timeout', 'xargs']);
const SHELLS = new Set(['sh', 'bash', 'zsh']);
const DIR_CHANGES = new Set(['cd', 'pushd', 'chdir', 'set-location', 'sl']);
const DELETERS = new Set(['rm', 'remove-item', 'ri', 'del', 'rd', 'rmdir']);
const READERS = new Set(['cat', 'type', 'less', 'more', 'head', 'tail', 'get-content', 'gc', 'bat']);
const WRITERS = new Set([
  'rm', 'del', 'remove-item', 'cp', 'mv', 'tee', 'touch', 'truncate', 'ln', 'install', 'chmod', 'chown',
  'copy-item', 'move-item', 'new-item', 'rename-item', 'set-content', 'add-content', 'out-file',
]);

// "/usr/bin/rm" and "C:\bin\rm" are both "rm".
function commandName(token) {
  return (token || '').replace(/\\/g, '/').split('/').pop().toLowerCase();
}

// Skips wrappers ("sudo -u root", "env A=1", "xargs") to the command they run.
function unwrap(tokens) {
  if (!WRAPPERS.has(commandName(tokens[0]))) return tokens;
  const known = (t) => [SHELLS, DELETERS, READERS, WRITERS, DIR_CHANGES].some((set) => set.has(commandName(t)));
  const start = tokens.findIndex((t, i) => i > 0 && known(t));
  return start === -1 ? tokens : tokens.slice(start);
}

// The script of "sh -c '<script>'" (also bash, zsh, and combined flags like -lc).
function shellScript(words) {
  if (!SHELLS.has(commandName(words[0]))) return null;
  const flag = words.findIndex((w, i) => i > 0 && /^-[a-z]*c[a-z]*$/i.test(w));
  return flag === -1 ? null : words[flag + 1] ?? '';
}

// Operands of "<" or ">" / ">>", attached ("<.env") or separate ("< .env").
function redirects(tokens, symbol) {
  const operator = new RegExp(`^\\d*${symbol}+`);
  return tokens.flatMap((t, i) => {
    if (!operator.test(t)) return [];
    const rest = t.replace(operator, '');
    return rest ? [rest] : tokens.slice(i + 1, i + 2);
  });
}

function writeTargets(tokens, words) {
  const name = commandName(words[0]);
  const inPlace = (name === 'sed' || name === 'perl') && words.some((w) => /^-[a-z]*i|^--in-place/.test(w));
  const args = WRITERS.has(name) || inPlace ? words.slice(1).filter((w) => !w.startsWith('-')) : [];
  return [...redirects(tokens, '>'), ...args];
}

function deletionTargets(words) {
  const cmd = commandName(words[0]);
  if (cmd === 'rm') {
    const flags = words.filter((w) => w.startsWith('-'));
    const short = flags.filter((f) => !f.startsWith('--')).join('');
    const recursive = /[rR]/.test(short) || flags.includes('--recursive');
    const force = /f/.test(short) || flags.includes('--force');
    if (recursive && force) return words.slice(1).filter((w) => !w.startsWith('-'));
  }
  if (DELETERS.has(cmd)) {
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

// cwd is null when a preceding cd could not be resolved statically.
function deletionAllowed(target, { root, cwd, config }) {
  // Variables and home shortcuts can't be resolved statically: block them.
  if (!target || /[$~`%]/.test(target)) return false;
  // A glob is judged by the directory before its wildcard component:
  // "dist/*" → "dist", but "dist*" → "." because it also matches "distribution".
  const head = target.split(/[*?[]/)[0];
  const literal = head === target ? target : head.replace(/[^\\/]*$/, '') || '.';
  if (cwd === null && !isAbsolute(literal)) return false;
  const abs = resolveFrom(cwd, literal);
  const r = normalize(root);
  // The checkout and its ancestors are never deletable, even inside the temp dir.
  if (isInside(r, abs)) return false;
  if (isInside(abs, r)) return abs.slice(r.length + 1).split('/').some((part) => config.deletableDirs.includes(part));
  const tmp = normalize(os.tmpdir());
  return isInside(abs, tmp) && !isInside(tmp, abs);
}

function isProtected(rel, config) {
  return config.protectedPaths.some((g) => globToRegExp(g).test(rel));
}

function checkShell(command, ctx) {
  const { root, config } = ctx;
  for (const rule of config.shell) {
    if (new RegExp(rule.pattern).test(command)) return { rule: rule.id, message: rule.message };
  }
  const flat = command.replace(/\s+/g, ' ');
  for (const m of config.migrationCommands) {
    if (flat.includes(m)) return { rule: 'migration', message: `Applying migrations (\`${m}\`) is a human action` };
  }
  let { cwd } = ctx;
  for (const tokens of segments(command)) {
    const words = unwrap(tokens);
    const name = commandName(words[0]);
    const script = shellScript(words);
    if (script !== null) {
      const inner = checkShell(script, { ...ctx, cwd });
      if (inner) return inner;
      continue;
    }
    if (DIR_CHANGES.has(name)) {
      const dir = words.slice(1).find((w) => !w.startsWith('-'));
      const resolvable = dir && !/[$~`%]/.test(dir) && (cwd !== null || isAbsolute(dir));
      cwd = resolvable ? resolveFrom(cwd ?? '/', dir) : null;
      continue;
    }
    const reads = [...redirects(tokens, '<'), ...(READERS.has(name) ? words.slice(1) : [])];
    if (reads.some((t) => isSecretFile(t, config))) {
      return { rule: 'print-env', message: 'Printing env or key files exposes secrets' };
    }
    for (const target of writeTargets(tokens, words)) {
      const rel = relativeToRoot(root, resolveFrom(cwd ?? root, target));
      if (rel !== null && isProtected(rel, config)) {
        return { rule: 'protected-path', message: `${rel} is a guardrail file; ask the human to change it` };
      }
    }
    const targets = deletionTargets(words);
    if (targets && (targets.length === 0 || !targets.every((t) => deletionAllowed(t, { ...ctx, cwd })))) {
      return { rule: 'recursive-delete', message: `Recursive force delete is only allowed in ${config.deletableDirs.join(', ')} or the OS temp dir` };
    }
  }
  return null;
}

function isSecretFile(file, config) {
  const base = normalize(file).split('/').pop();
  return config.secretFiles.some((p) => new RegExp(p, 'i').test(base));
}

// Lines of `after` beyond their count in `before`: one more copy of an
// existing suppression is new.
function addedLines(before, after) {
  const counts = new Map();
  for (const line of (before || '').split(/\r?\n/)) counts.set(line, (counts.get(line) ?? 0) + 1);
  return (after || '').split(/\r?\n/).filter((line) => {
    const left = counts.get(line) ?? 0;
    counts.set(line, left - 1);
    return left <= 0;
  });
}

function checkWrite(input, toolName, { root, config }) {
  const file = input.file_path || '';
  const rel = relativeToRoot(root, file);
  if (rel !== null && isProtected(rel, config)) {
    return { rule: 'protected-path', message: `${rel} is a guardrail file; ask the human to change it` };
  }
  if (isSecretFile(file, config)) return { rule: 'write-secret', message: 'Env and key files may hold secrets' };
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
