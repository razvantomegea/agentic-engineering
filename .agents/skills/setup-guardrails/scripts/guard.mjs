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

// Wrapper prefixes (`VAR=value`, `sudo`, `env`) must not hide the real command.
// Grouped short flags (`sudo -nu root`, `env -iu FOO`) stop at the first letter
// that consumes an attached or separate argument.
const SUDO_SHORT_ARG = new Set(['g', 'h', 'p', 'u', 'U', 'r', 't', 'C', 'D', 'R', 'T']);
const SUDO_LONG_ARG = new Set([
  '--group', '--host', '--prompt', '--user', '--other-user', '--role', '--type',
  '--close-from', '--chdir', '--chroot', '--command-timeout',
]);
const ENV_SHORT_ARG = new Set(['u', 'C', 'P', 'S']);
const ENV_LONG_ARG = new Set(['--unset', '--chdir', '--altpath', '--split-string']);
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

function unwrapCommand(tokens) {
  let words = tokens;
  let i = 0;
  let splits = 0;
  while (i < words.length) {
    if (ENV_ASSIGNMENT.test(words[i])) {
      i += 1;
      continue;
    }
    const head = words[i].toLowerCase();
    if (head !== 'sudo' && head !== 'env') break;
    const isEnv = head === 'env';
    const shortArg = isEnv ? ENV_SHORT_ARG : SUDO_SHORT_ARG;
    const longArg = isEnv ? ENV_LONG_ARG : SUDO_LONG_ARG;
    i += 1;
    while (i < words.length) {
      const word = words[i];
      if (word === '--') {
        i += 1;
        break;
      }
      if (isEnv && word === '-') {
        i += 1;
        continue;
      }
      if (word.startsWith('--')) {
        const eq = word.indexOf('=');
        const name = eq === -1 ? word : word.slice(0, eq);
        const val = eq !== -1 ? word.slice(eq + 1) : longArg.has(name) ? words[i + 1] : null;
        i += eq === -1 && longArg.has(name) ? 2 : 1;
        if (isEnv && name === '--split-string' && val && splits < 4) {
          splits += 1;
          words = [...(segments(val)[0]?.tokens || []), ...words.slice(i)];
          i = 0;
          break;
        }
        continue;
      }
      if (word.startsWith('-') && word.length > 1) {
        let splitVal = null;
        let advance = 1;
        for (let j = 1; j < word.length; j += 1) {
          const ch = word[j];
          if (shortArg.has(ch)) {
            const attached = j < word.length - 1 ? word.slice(j + 1) : null;
            const val = attached ?? words[i + 1];
            if (attached === null) advance = 2;
            if (isEnv && ch === 'S' && val) splitVal = val;
            break;
          }
        }
        i += advance;
        if (splitVal !== null && splits < 4) {
          splits += 1;
          words = [...(segments(splitVal)[0]?.tokens || []), ...words.slice(i)];
          i = 0;
          break;
        }
        continue;
      }
      if (!isEnv && ENV_ASSIGNMENT.test(word)) {
        i += 1;
        continue;
      }
      break;
    }
  }
  return words.slice(i);
}

function psSwitch(word) {
  const lower = word.toLowerCase();
  if (!lower.startsWith('-') || lower.startsWith('--')) return null;
  const colon = lower.indexOf(':');
  const name = colon === -1 ? lower : lower.slice(0, colon);
  if (name.length < 2) return null;
  const raw = colon === -1 ? null : lower.slice(colon + 1);
  // Fail closed on dynamic values (`:$var`); only explicit false literals turn a switch off.
  const enabled = raw === null || (raw !== '$false' && raw !== 'false' && raw !== '0');
  return { name, enabled, hasColon: colon !== -1 };
}

const PS_RM_PARAMS = ['-recurse', '-force', '-path', '-literalpath', '-confirm', '-whatif', '-filter', '-include', '-exclude'];

function isPsRmFlag(word) {
  const sw = psSwitch(word);
  if (!sw) return false;
  return sw.hasColon || (sw.name.length > 2 && PS_RM_PARAMS.some((p) => p.startsWith(sw.name)));
}

// Git global options that take a value. Attached forms (-Cdir, --git-dir=dir)
// stay one token; grouped short options (-pC dir) consume the next token at -C/-c.
const GIT_SHORT_ARG = new Set(['C', 'c']);
const GIT_LONG_ARG = new Set(['--git-dir', '--work-tree', '--namespace', '--config-env', '--super-prefix', '--exec-path']);

function gitInvocation(tokens) {
  if ((tokens[0] || '').toLowerCase() !== 'git') return null;
  let i = 1;
  while (i < tokens.length && tokens[i].startsWith('-')) {
    const opt = tokens[i];
    i += 1;
    if (opt === '--') break;
    if (opt.startsWith('--')) {
      const name = opt.split('=')[0];
      if (GIT_LONG_ARG.has(name) && !opt.includes('=') && i < tokens.length) i += 1;
      continue;
    }
    for (let j = 1; j < opt.length; j += 1) {
      if (GIT_SHORT_ARG.has(opt[j])) {
        if (j === opt.length - 1 && i < tokens.length) i += 1;
        break;
      }
    }
  }
  return i < tokens.length ? tokens.slice(i) : null;
}

// Value-taking options on checkout/switch/restore/reset so attached values
// (`-bfeature`, `-cfeature`) are not misread as `-f` and separate values are
// not misread as path operands.
const GIT_SUB_SHORT_ARG = new Set(['b', 'B', 'c', 'C', 's', 'U']);
const GIT_SUB_LONG_ARG = new Set(['--orphan', '--conflict', '--pathspec-from-file', '--create', '--force-create', '--source']);

function parseGitSubArgs(args) {
  const shorts = new Set();
  const longs = [];
  const beforeSep = [];
  const afterSep = [];
  let hasSep = false;
  for (let i = 1; i < args.length; i += 1) {
    const arg = args[i];
    if (hasSep) {
      afterSep.push(arg);
      continue;
    }
    if (arg === '--') {
      hasSep = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const name = arg.toLowerCase().split('=')[0];
      longs.push(name);
      if (!arg.includes('=') && GIT_SUB_LONG_ARG.has(name)) i += 1;
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      for (let j = 1; j < arg.length; j += 1) {
        const ch = arg[j];
        shorts.add(ch);
        if (GIT_SUB_SHORT_ARG.has(ch)) {
          if (j === arg.length - 1) i += 1;
          break;
        }
      }
      continue;
    }
    beforeSep.push(arg);
  }
  return { shorts, longs, beforeSep, afterSep, hasSep };
}

// Separate Git pathspec magic (`:/`, `:/*`, `:(top,glob)**`, `::*`) from the
// pattern before checking whether the remaining path selects the whole tree.
function splitPathspec(token) {
  const slash = token.replace(/\\/g, '/');
  if (!slash.startsWith(':')) return { hasMagic: false, pattern: slash };
  const match = /^:(?:\([^)]*\)|[!/^?]*:|[!/^?]+)/.exec(slash);
  if (!match) return { hasMagic: false, pattern: slash };
  return { hasMagic: true, pattern: slash.slice(match[0].length).replace(/^\/+/, '') };
}

function isWholeTreePath(token) {
  const { pattern } = splitPathspec(token);
  const normalized = pattern ? path.posix.normalize(pattern) : '.';
  const spec = normalized === './' || normalized === '' || normalized === '/' ? '.' : normalized;
  return spec === '.' || spec === '*' || spec === '**';
}

function isParentWalk(token) {
  const { pattern } = splitPathspec(token);
  const normalized = path.posix.normalize(pattern || '.');
  return normalized === '..' || (normalized.startsWith('../') && normalized.split('/').every((p) => p === '..'));
}

// Bare names like `release/v1.2` or `src/a.ts` are valid branch names, so
// `git checkout -f <name>` can switch branches and wipe dirty files. Without
// `--`, only an explicit `./` or `../` subpath is unambiguously a file path.
function isUnambiguousNarrowPath(token) {
  if (isWholeTreePath(token) || isParentWalk(token)) return false;
  const slash = token.replace(/\\/g, '/');
  return slash.startsWith('./') || slash.startsWith('../');
}

function longPrefix(longs, full) {
  return longs.some((name) => name.length >= 3 && full.startsWith(name));
}

// Forms the config regexes miss: quotes (the tokenizer already removed them),
// `src/../.`, pathspec magic, globs, option prefixes, and `switch`/`checkout -f`.
function gitWorktreeDiscard(tokens, { incompleteContinuation = false } = {}) {
  const args = gitInvocation(tokens);
  if (!args) return null;
  const sub = args[0].toLowerCase();
  const { shorts, longs, beforeSep, afterSep, hasSep } = parseGitSubArgs(args);
  const ops = [...beforeSep, ...afterSep];
  if (incompleteContinuation && !hasSep && ops.length === 1 && ops[0] === '\\') return null;
  if ((sub === 'checkout' || sub === 'restore') && ops.some(isWholeTreePath)) {
    const rule = sub === 'checkout' ? 'git-checkout-all' : 'git-restore-all';
    const message = sub === 'checkout' ? 'git checkout . discards all changes' : 'git restore . discards all changes';
    return { rule, message };
  }
  if (sub === 'checkout' && shorts.has('f')) {
    const narrowed = hasSep
      ? afterSep.length > 0 && afterSep.every((op) => !isWholeTreePath(op) && !isParentWalk(op))
      : beforeSep.some(isUnambiguousNarrowPath);
    if (!narrowed) return { rule: 'git-checkout-all', message: 'git checkout -f discards local changes' };
  }
  if (sub === 'switch' && (shorts.has('f') || longPrefix(longs, '--discard-changes'))) {
    return { rule: 'git-switch-discard', message: 'git switch -f discards local changes' };
  }
  if (sub === 'reset' && longPrefix(longs, '--hard')) {
    return { rule: 'git-reset-hard', message: 'git reset --hard discards work' };
  }
  return null;
}

// Minimal shell tokenizer: splits on whitespace, honours quotes, and starts a
// new segment at ; & | and newlines. Tracks whether a segment followed `\<newline>`.
function segments(command) {
  const out = [{ tokens: [], afterContinuation: false, endsWithContinuation: false }];
  let token = '';
  let quote = null;
  let hasToken = false;
  const push = () => {
    if (hasToken) out[out.length - 1].tokens.push(token);
    token = '';
    hasToken = false;
  };
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) quote = null;
      else token += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (/\s/.test(ch) && ch !== '\n') {
      push();
    } else if (ch === ';' || ch === '&' || ch === '|' || ch === '\n') {
      const continued = ch === '\n' && ((i > 0 && command[i - 1] === '\\') || (i > 1 && command[i - 1] === '\r' && command[i - 2] === '\\'));
      push();
      if (continued) out[out.length - 1].endsWithContinuation = true;
      if (out[out.length - 1].tokens.length) out.push({ tokens: [], afterContinuation: continued, endsWithContinuation: false });
      else out[out.length - 1].afterContinuation = continued;
    } else {
      token += ch;
      hasToken = true;
    }
  }
  push();
  return out.filter((s) => s.tokens.length);
}

function deletionTargets(words, { incompleteContinuation = false } = {}) {
  const cmd = (words[0] || '').toLowerCase();
  if (cmd === 'rm' && !words.slice(1).some(isPsRmFlag)) {
    const flags = words.filter((w) => w.startsWith('-'));
    const short = flags.filter((f) => !f.startsWith('--')).join('');
    const recursive = /[rR]/.test(short) || flags.includes('--recursive');
    const force = /f/.test(short) || flags.includes('--force');
    if (recursive && force) {
      const targets = words.slice(1).filter((w) => !w.startsWith('-'));
      if (incompleteContinuation && targets.length === 1 && targets[0] === '\\') return null;
      return targets;
    }
  }
  if (['remove-item', 'ri', 'rm', 'del', 'rd', 'rmdir'].includes(cmd)) {
    const lower = words.map((w) => w.toLowerCase());
    // `-r` is the unique prefix of -Recurse; `-Recurse:$false` / `:0` turns the switch off.
    const has = (full) => words.slice(1).some((w) => {
      const sw = psSwitch(w);
      return sw !== null && sw.enabled && full.startsWith(sw.name);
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

function checkShellVariant(text, ctx, unjoined) {
  const { config } = ctx;
  for (const rule of config.shell) {
    if (new RegExp(rule.pattern).test(text)) return { rule: rule.id, message: rule.message };
  }
  const flat = text.replace(/\s+/g, ' ');
  for (const m of config.migrationCommands) {
    if (flat.includes(m)) return { rule: 'migration', message: `Applying migrations (\`${m}\`) is a human action` };
  }
  for (const seg of segments(text)) {
    const tokens = unwrapCommand(seg.tokens);
    const cmd = (tokens[0] || '').toLowerCase();
    if (['cat', 'type', 'less', 'more', 'head', 'tail', 'get-content', 'gc', 'bat'].includes(cmd)) {
      if (tokens.slice(1).some((t) => isSecretFile(t, config))) {
        return { rule: 'print-env', message: 'Printing env or key files exposes secrets' };
      }
    }
    const opts = { incompleteContinuation: unjoined && !seg.afterContinuation && seg.endsWithContinuation };
    const discard = gitWorktreeDiscard(tokens, opts);
    if (discard) return discard;
    const targets = deletionTargets(tokens, opts);
    if (targets && (targets.length === 0 || !targets.every((t) => deletionAllowed(t, ctx)))) {
      return { rule: 'recursive-delete', message: `Recursive force delete is only allowed in ${config.deletableDirs.join(', ')} or the OS temp dir` };
    }
  }
  return null;
}

function checkShell(command, ctx) {
  // Bash joins `\<newline>` continuations (`git reset \\\n  --hard`), while
  // PowerShell treats `\` as a literal character and starts a new command on
  // the next line (`Write-Output \\\nRemove-Item -Recurse -Force src`). Check both.
  const joined = command.replace(/\\\r?\n/g, '');
  const hit = checkShellVariant(joined, ctx, false);
  if (hit || joined === command) return hit;
  return checkShellVariant(command, ctx, true);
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
