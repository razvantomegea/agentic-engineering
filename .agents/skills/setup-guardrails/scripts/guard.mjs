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

// sudo's boolean flags must not swallow the real command, and flags that take
// a value (-u, -g, -D, …) must. VAR=value assignments sit between the two.
const SUDO_TAKES_ARG = new Set([
  '-g', '-h', '-p', '-u', '-U', '-r', '-t', '-C', '-D', '-R', '-T',
  '--group', '--host', '--prompt', '--user', '--other-user', '--role', '--type',
  '--close-from', '--chdir', '--chroot', '--command-timeout',
]);

function stripSudo(tokens) {
  if ((tokens[0] || '').toLowerCase() !== 'sudo') return tokens;
  let i = 1;
  while (i < tokens.length) {
    const word = tokens[i];
    if (word === '--') {
      i += 1;
      break;
    }
    if (word.startsWith('-')) {
      const name = word.split('=')[0];
      i += 1;
      if (!word.includes('=') && SUDO_TAKES_ARG.has(name)) i += 1;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) {
      i += 1;
      continue;
    }
    break;
  }
  return tokens.slice(i);
}

function psFlagName(word) {
  const lower = word.toLowerCase();
  if (!lower.startsWith('-')) return null;
  const name = lower.split(':')[0];
  return name.length >= 2 ? name : null;
}

// Git global options that take a separate argument. Attached forms (-Cdir,
// --git-dir=dir) stay one token.
const GIT_TAKES_ARG = new Set([
  '-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--super-prefix', '--exec-path',
]);

function gitInvocation(tokens) {
  if ((tokens[0] || '').toLowerCase() !== 'git') return null;
  let i = 1;
  while (i < tokens.length && tokens[i].startsWith('-')) {
    const opt = tokens[i];
    i += 1;
    if (opt === '--') break;
    const name = opt.split('=')[0];
    if (GIT_TAKES_ARG.has(name) && !opt.includes('=') && i < tokens.length && !tokens[i].startsWith('-')) i += 1;
  }
  return i < tokens.length ? tokens.slice(i) : null;
}

function flagTokens(args) {
  const flags = [];
  for (let i = 1; i < args.length; i += 1) {
    if (args[i] === '--') break;
    if (args[i].startsWith('-')) flags.push(args[i]);
  }
  return flags;
}

function operands(args) {
  const out = [];
  let paths = false;
  for (let i = 1; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--') {
      paths = true;
      continue;
    }
    if (!paths && arg.startsWith('-')) continue;
    out.push(arg);
  }
  return out;
}

// `./` survives posix.normalize; it is still the whole tree. Pathspec magic
// (`:/`, `:(top)`) is not a filesystem path and must not be collapsed.
function canonicalSpec(token) {
  const slash = token.replace(/\\/g, '/');
  if (slash.startsWith(':')) return slash;
  const normalized = path.posix.normalize(slash);
  return normalized === './' || normalized === '' ? '.' : normalized;
}

function isWholeTreePath(token) {
  const spec = canonicalSpec(token);
  return spec === '.' || spec === '*' || spec === ':/' || spec === ':(top)' || spec === ':(top)*';
}

// `git checkout -f src/a.ts` touches one file. `git checkout -f main`,
// `v1.2.3`, and `origin/main` restore the whole tree: a narrowing path is the
// only operand shape that contains both a slash and a dot.
function isNarrowPath(token) {
  if (isWholeTreePath(token)) return false;
  const spec = canonicalSpec(token);
  return spec.includes('/') && spec.includes('.');
}

function shortHas(args, letter) {
  return flagTokens(args).some((flag) => !flag.startsWith('--') && flag.includes(letter));
}

function longPrefix(args, full) {
  return flagTokens(args).some((flag) => {
    const name = flag.toLowerCase().split('=')[0];
    return name.startsWith('--') && name.length >= 3 && full.startsWith(name);
  });
}

// Forms the config regexes miss: quotes (the tokenizer already removed them),
// `src/../.`, pathspec magic, globs, option prefixes, and `switch`/`checkout -f`.
function gitWorktreeDiscard(tokens) {
  const args = gitInvocation(tokens);
  if (!args) return null;
  const sub = args[0].toLowerCase();
  const ops = operands(args);
  if ((sub === 'checkout' || sub === 'restore') && ops.some(isWholeTreePath)) {
    const rule = sub === 'checkout' ? 'git-checkout-all' : 'git-restore-all';
    const message = sub === 'checkout' ? 'git checkout . discards all changes' : 'git restore . discards all changes';
    return { rule, message };
  }
  if (sub === 'checkout' && shortHas(args, 'f') && !ops.some(isNarrowPath)) {
    return { rule: 'git-checkout-all', message: 'git checkout -f discards local changes' };
  }
  if (sub === 'switch' && (shortHas(args, 'f') || longPrefix(args, '--discard-changes'))) {
    return { rule: 'git-switch-discard', message: 'git switch -f discards local changes' };
  }
  if (sub === 'reset' && longPrefix(args, '--hard')) {
    return { rule: 'git-reset-hard', message: 'git reset --hard discards work' };
  }
  return null;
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
  const words = stripSudo(tokens);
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
    // `-r` is the unique prefix of -Recurse (length 2). `-Recurse:$true` is
    // the same switch. The old length check ignored both.
    const has = (full) => words.some((w) => {
      const name = psFlagName(w);
      return name !== null && full.startsWith(name);
    });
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
  // Bash removes backslash-newline before parsing. An indented continuation
  // (`git reset \\\n  --hard`) otherwise hides the destructive token.
  const normalized = command.replace(/\\\r?\n/g, '');
  for (const rule of config.shell) {
    if (new RegExp(rule.pattern).test(normalized)) return { rule: rule.id, message: rule.message };
  }
  const flat = normalized.replace(/\s+/g, ' ');
  for (const m of config.migrationCommands) {
    if (flat.includes(m)) return { rule: 'migration', message: `Applying migrations (\`${m}\`) is a human action` };
  }
  for (const raw of segments(normalized)) {
    const tokens = stripSudo(raw);
    const cmd = (tokens[0] || '').toLowerCase();
    if (['cat', 'type', 'less', 'more', 'head', 'tail', 'get-content', 'gc', 'bat'].includes(cmd)) {
      if (tokens.slice(1).some((t) => isSecretFile(t, config))) {
        return { rule: 'print-env', message: 'Printing env or key files exposes secrets' };
      }
    }
    const discard = gitWorktreeDiscard(tokens);
    if (discard) return discard;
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
