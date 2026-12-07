#!/usr/bin/env node
// Agent guard: a PreToolUse hook for coding agents (Claude Code format).
// Reads the hook payload as JSON on stdin. Exit 0 = allow, exit 2 + stderr = block.
// Rules live in guard.config.json next to this file (or $AGENT_GUARD_CONFIG).
// Zero dependencies; runs on Windows, macOS and Linux.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = process.env.AGENT_GUARD_CONFIG ?? path.join(HERE, 'guard.config.json');

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function toPosix(p) {
  return String(p ?? '').replace(/\\/g, '/');
}

function projectRelative(filePath, root) {
  const file = toPosix(filePath);
  const base = toPosix(root).replace(/\/+$/, '');
  if (base && file.toLowerCase().startsWith(`${base.toLowerCase()}/`)) {
    return file.slice(base.length + 1);
  }
  return file.replace(/^\.\//, '');
}

function extensionOf(filePath) {
  const ext = path.extname(toPosix(filePath)).slice(1).toLowerCase();
  return ext;
}

function block(id, reason, detail) {
  const lines = [
    `BLOCKED by agent guard [${id}]: ${reason}`,
    detail ? `Matched: ${detail}` : '',
    'Fix the root cause instead. If this action is genuinely required, stop and ask the human;',
    'only a human may change .claude/hooks/guard.config.json.',
  ].filter(Boolean);
  process.stderr.write(`${lines.join('\n')}\n`);
  process.exit(2);
}

// ---------- shell ----------

function splitSegments(command) {
  return command.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean);
}

function stripQuotes(token) {
  return token.replace(/^['"]|['"]$/g, '');
}

function checkRecursiveDelete(command, allowed) {
  const allowedSet = new Set(allowed.map((a) => a.toLowerCase()));
  for (const segment of splitSegments(command)) {
    const tokens = segment.split(/\s+/).map(stripQuotes);
    while (tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) tokens.shift();
    if (tokens[0] === 'sudo') tokens.shift();
    const cmd = (tokens[0] ?? '').toLowerCase();
    let recursive = false;
    let targets = [];
    if (cmd === 'rm') {
      recursive = tokens.some((t) => /^-[a-zA-Z]*[rR]/.test(t) || t === '--recursive');
      targets = tokens.slice(1).filter((t) => !t.startsWith('-'));
    } else if (cmd === 'rimraf' || cmd === 'del-cli') {
      recursive = true;
      targets = tokens.slice(1).filter((t) => !t.startsWith('-'));
    } else if (['remove-item', 'ri', 'rd', 'rmdir', 'del', 'erase'].includes(cmd)) {
      recursive = tokens.some((t) => /^-(recurse|r)$/i.test(t) || /^\/s$/i.test(t));
      targets = tokens.slice(1).filter((t) => !t.startsWith('-') && !t.startsWith('/'));
    }
    if (!recursive) continue;
    if (targets.length === 0) block('rm-recursive', 'Recursive delete without explicit targets.', segment);
    for (const raw of targets) {
      const target = toPosix(raw).replace(/\/+$/, '');
      const name = target.split('/').pop()?.toLowerCase() ?? '';
      const unsafe =
        target === '' ||
        target.startsWith('/') ||
        target.startsWith('~') ||
        /^[a-zA-Z]:/.test(target) ||
        target.includes('..') ||
        /[*?$]/.test(target) ||
        !allowedSet.has(name);
      if (unsafe) {
        block(
          'rm-recursive',
          `Recursive delete is only allowed for build/cache folders (${allowed.join(', ')}).`,
          segment,
        );
      }
    }
  }
}

function checkShellWritesProtected(command, protectedRes) {
  const writeVerb =
    /(>{1,2}|\btee\b|\bsed\s+-i|\bperl\s+-pi|\bmv\b|\bcp\b|\brm\b|\bln\b|\btruncate\b|\bchmod\b|Set-Content|Add-Content|Out-File|Move-Item|Copy-Item|Remove-Item|New-Item)/;
  for (const segment of splitSegments(command)) {
    if (!writeVerb.test(segment)) continue;
    const tokens = segment.split(/\s+|>+/).map(stripQuotes).map(toPosix).filter(Boolean);
    for (const token of tokens) {
      const rel = token.replace(/^\.\//, '');
      if (protectedRes.some((re) => re.test(rel))) {
        block('protected-path', 'Guardrail files may only be changed by a human.', segment);
      }
    }
  }
}

function checkShell(command, config) {
  for (const rule of config.shell) {
    const re = new RegExp(rule.pattern, 'i');
    const m = re.exec(command);
    if (m) block(rule.id, rule.reason, m[0].trim());
  }
  checkRecursiveDelete(command, config.rmRecursiveAllowed);
  checkShellWritesProtected(command, config.protectedPaths.map((p) => new RegExp(p)));
}

// ---------- files ----------

function checkSecretPath(filePath, config) {
  const rel = toPosix(filePath);
  for (const pattern of config.secretPaths) {
    if (new RegExp(pattern, 'i').test(rel)) {
      block('secret-file', 'Secrets files are never read by agents. Use the validated env module or `.env.example`.', rel);
    }
  }
}

function countMatches(text, re) {
  if (!text) return 0;
  return [...text.matchAll(new RegExp(re.source, 'gm'))].length;
}

function firstMatchLine(text, re) {
  const m = new RegExp(re.source, 'm').exec(text);
  if (!m) return '';
  const start = text.lastIndexOf('\n', m.index) + 1;
  const end = text.indexOf('\n', m.index);
  return text.slice(start, end === -1 ? undefined : end).trim().slice(0, 160);
}

function checkEdit(rel, before, after, config) {
  if (config.protectedPaths.some((p) => new RegExp(p).test(rel))) {
    block('protected-path', 'Guardrail files (hooks, CI, lint/boundary config, baselines) may only be changed by a human.', rel);
  }
  for (const rule of config.loosening) {
    if (!new RegExp(rule.files).test(rel)) continue;
    const re = new RegExp(rule.pattern, 'm');
    if (rule.mode === 'removed') {
      // Deleting a required line is loosening too: block when the edit has fewer matches than before.
      if (countMatches(after, re) < countMatches(before, re)) block(rule.id, rule.reason, firstMatchLine(before, re));
    } else if (countMatches(after, re) > countMatches(before, re)) {
      block(rule.id, rule.reason, firstMatchLine(after, re));
    }
  }
  const ext = extensionOf(rel);
  for (const rule of config.suppressions) {
    if (!rule.ext.split(',').includes(ext)) continue;
    const re = new RegExp(rule.pattern, 'm');
    if (countMatches(after, re) > countMatches(before, re)) block(rule.id, rule.reason, firstMatchLine(after, re));
  }
}

function readIfExists(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

// ---------- main ----------

function main() {
  const raw = readStdin();
  if (!raw.trim()) return;
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    block('bad-payload', 'Hook payload was not valid JSON.', raw.slice(0, 80));
  }
  const config = loadConfig();
  const tool = String(payload.tool_name ?? '');
  const input = payload.tool_input ?? {};
  const root = process.env.CLAUDE_PROJECT_DIR ?? payload.cwd ?? process.cwd();

  if (typeof input.command === 'string') {
    checkShell(input.command, config);
  }

  const filePath = input.file_path ?? input.notebook_path ?? input.path;
  if (typeof filePath === 'string' && filePath) {
    const rel = projectRelative(filePath, root);
    checkSecretPath(rel, config);

    if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(tool)) {
      const absolute = path.isAbsolute(filePath) ? filePath : path.join(root, filePath);
      if (tool === 'Write') {
        checkEdit(rel, readIfExists(absolute), String(input.content ?? ''), config);
      } else if (tool === 'Edit') {
        checkEdit(rel, String(input.old_string ?? ''), String(input.new_string ?? ''), config);
      } else if (tool === 'MultiEdit') {
        const edits = Array.isArray(input.edits) ? input.edits : [];
        checkEdit(
          rel,
          edits.map((e) => String(e.old_string ?? '')).join('\n'),
          edits.map((e) => String(e.new_string ?? '')).join('\n'),
          config,
        );
      } else {
        checkEdit(rel, '', String(input.new_source ?? ''), config);
      }
    }
  }
  if (typeof input.glob === 'string') checkSecretPath(input.glob, config);
}

main();
