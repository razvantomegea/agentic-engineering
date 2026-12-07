#!/usr/bin/env node
// TypeScript standard: detect a repo's stack and audit it against STANDARD.md.
// Usage: node ts-standard.mjs detect [dir] [--json]
//        node ts-standard.mjs audit  [dir] [--json]
// Zero dependencies. Read-only: never writes to the repo.
// Exit code: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [mode = 'audit', ...rest] = process.argv.slice(2);
const asJson = rest.includes('--json');
const root = path.resolve(rest.find((a) => !a.startsWith('--')) ?? '.');

const exists = (p) => fs.existsSync(path.join(root, p));
const read = (p) => {
  try {
    return fs.readFileSync(path.join(root, p), 'utf8');
  } catch {
    return '';
  }
};

function parseJsonc(text) {
  if (!text) return null;
  try {
    const noComments = text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? '');
    return JSON.parse(noComments.replace(/,(\s*[}\]])/g, '$1'));
  } catch {
    return null;
  }
}

const pkg = parseJsonc(read('package.json')) ?? {};
const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
const has = (name) => Object.hasOwn(deps, name);
const scripts = pkg.scripts ?? {};

function installedVersion(name) {
  const p = parseJsonc(read(`node_modules/${name}/package.json`));
  return p?.version ?? null;
}

function firstExisting(list) {
  return list.find(exists) ?? null;
}

function walk(dir, out = [], depth = 0) {
  if (depth > 8) return out;
  let entries = [];
  try {
    entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (['node_modules', 'dist', 'build', '.next', '.git', 'coverage', '.turbo', 'out'].includes(e.name)) continue;
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) walk(rel, out, depth + 1);
    else if (/\.(ts|tsx|mts|cts)$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(rel);
  }
  return out;
}

// ---------- detect ----------

function detect() {
  const lockfiles = ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lock', 'bun.lockb'].filter(exists);
  const frameworks = [
    ['next', 'nextjs'], ['@nestjs/core', 'nestjs'], ['@angular/core', 'angular'], ['vite', 'vite'],
    ['react', 'react'], ['vue', 'vue'], ['svelte', 'svelte'], ['hono', 'hono'], ['fastify', 'fastify'],
    ['express', 'express'], ['electron', 'electron'], ['react-native', 'react-native'], ['expo', 'expo'],
  ].filter(([dep]) => has(dep)).map(([, name]) => name);
  const monorepo = exists('pnpm-workspace.yaml') || Array.isArray(pkg.workspaces) || Boolean(pkg.workspaces?.packages);
  let profile = 'node-service';
  if (monorepo) profile = 'monorepo';
  else if (frameworks.includes('nextjs')) profile = 'nextjs';
  else if (frameworks.includes('angular')) profile = 'angular';
  else if (frameworks.includes('nestjs')) profile = 'nestjs';
  else if (frameworks.includes('vite') || frameworks.includes('react') || frameworks.includes('vue') || frameworks.includes('svelte')) profile = 'web-spa';
  else if (pkg.bin) profile = 'cli';
  else if (pkg.exports && !pkg.private) profile = 'library';

  const tools = Object.fromEntries(
    ['typescript', '@biomejs/biome', 'oxlint', 'oxlint-tsgolint', 'oxfmt', 'eslint', 'typescript-eslint', 'prettier',
      'fallow', 'knip', 'dependency-cruiser', 'vitest', 'jest', 'lefthook', 'husky', 'zod', 'tsdown']
      .filter(has)
      .map((t) => [t, installedVersion(t) ?? deps[t]]),
  );
  const ci = ['.github/workflows', '.gitlab-ci.yml', 'bitbucket-pipelines.yml', 'azure-pipelines.yml', 'Jenkinsfile'].filter(exists);
  return {
    root,
    name: pkg.name ?? path.basename(root),
    profile,
    frameworks,
    monorepo,
    packageManager: pkg.packageManager ?? null,
    lockfiles,
    moduleType: pkg.type ?? 'commonjs',
    node: (read('.nvmrc') || read('.node-version')).trim() || pkg.engines?.node || null,
    tools,
    configs: {
      tsconfig: firstExisting(['tsconfig.json']),
      lint: firstExisting(['biome.json', 'biome.jsonc', '.oxlintrc.json', 'oxlint.config.ts', 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.ts', '.eslintrc.json', '.eslintrc.cjs']),
      format: firstExisting(['biome.json', 'biome.jsonc', '.oxfmtrc.json', '.oxfmtrc.jsonc', '.prettierrc', '.prettierrc.json', 'prettier.config.js', 'prettier.config.mjs']),
      architecture: firstExisting(['.fallowrc.json', '.fallowrc.jsonc', 'fallow.toml', 'knip.json', 'knip.config.ts', '.dependency-cruiser.cjs', '.dependency-cruiser.js']),
      gitHooks: firstExisting(['lefthook.yml', 'lefthook.yaml', '.husky']),
      agents: firstExisting(['AGENTS.md']),
      claude: firstExisting(['CLAUDE.md']),
      guard: firstExisting(['.claude/hooks/guard.mjs']),
    },
    ci,
    scripts: Object.keys(scripts),
  };
}

// ---------- audit ----------

const STRICT_FLAGS = {
  strict: 'FAIL', noUncheckedIndexedAccess: 'FAIL', noImplicitOverride: 'FAIL', noImplicitReturns: 'FAIL',
  noFallthroughCasesInSwitch: 'FAIL', verbatimModuleSyntax: 'WARN', exactOptionalPropertyTypes: 'WARN',
  noPropertyAccessFromIndexSignature: 'WARN', erasableSyntaxOnly: 'WARN',
};
// Each requirement: [oxlint/ESLint rule name, Biome rule name].
const REQUIRED_LINT_RULES = [
  ['no-explicit-any', 'noExplicitAny'], ['no-floating-promises', 'noFloatingPromises'],
  ['no-misused-promises', 'noMisusedPromises'], ['ban-ts-comment', 'noTsIgnore'],
  ['switch-exhaustiveness-check', 'useExhaustiveSwitchCases'], ['no-non-null-assertion', 'noNonNullAssertion'],
  ['no-process-env', 'noProcessEnv'], ['no-focused-tests', 'noFocusedTests'], ['no-disabled-tests', 'noSkippedTests'],
];

function effectiveTsconfig(facts) {
  const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
  if (fs.existsSync(bin) && facts.configs.tsconfig) {
    try {
      const out = execFileSync(bin, ['--showConfig', '-p', root], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32' });
      return { options: parseJsonc(out)?.compilerOptions ?? {}, source: 'tsc --showConfig' };
    } catch {
      /* fall through to raw parse */
    }
  }
  return { options: parseJsonc(read('tsconfig.json'))?.compilerOptions ?? {}, source: 'tsconfig.json (extends not resolved)' };
}

function audit(facts) {
  const results = [];
  const add = (id, status, check, detail = '') => results.push({ id, status, check, detail });
  const lintText = facts.configs.lint ? read(facts.configs.lint) : '';
  const fwExempt = facts.frameworks.some((f) => ['nestjs', 'angular'].includes(f));

  add('TS-01', facts.configs.agents ? (read('AGENTS.md').split('\n').length <= 80 ? 'PASS' : 'WARN') : 'FAIL',
    'AGENTS.md exists and stays short (≤80 lines)', facts.configs.agents ? `${read('AGENTS.md').split('\n').length} lines` : 'missing');
  add('TS-02', /@AGENTS\.md/.test(read('CLAUDE.md')) ? 'PASS' : 'WARN', 'CLAUDE.md imports AGENTS.md (`@AGENTS.md`)');
  add('TS-03', facts.packageManager && facts.lockfiles.length === 1 ? 'PASS' : 'FAIL',
    'packageManager pinned and exactly one lockfile', `${facts.packageManager ?? 'no packageManager'}; lockfiles: ${facts.lockfiles.join(', ') || 'none'}`);
  add('TS-04', facts.node ? 'PASS' : 'FAIL', 'Node version pinned (.nvmrc / .node-version / engines.node)', facts.node ?? 'missing');
  add('TS-05', facts.moduleType === 'module' ? 'PASS' : fwExempt ? 'WARN' : 'FAIL', 'package.json "type": "module" (ESM only)', facts.moduleType);

  const missing = ['check', 'typecheck', 'lint', 'test'].filter((s) => !scripts[s]);
  const biomeCheck = /\bbiome\s+(check|ci)\b/.test(scripts.lint ?? '');
  const fmt = biomeCheck || scripts['format:check'] || scripts['fmt:check'];
  add('TS-06', missing.length === 0 && fmt ? 'PASS' : 'FAIL', 'Scripts: check, typecheck, lint (incl. format check), test',
    [...missing, fmt ? null : 'format check'].filter(Boolean).join(', ') || 'ok');
  const check = scripts.check ?? '';
  const expanded = expandScript(check);
  const stages = {
    format: /\bbiome\s+(check|ci)\b|\bbiome\s+format\b|prettier\b[^&|]*--check|oxfmt\b[^&|]*--check/,
    lint: /\bbiome\s+(check|ci|lint)\b|\boxlint\b|\beslint\b/,
    typecheck: /\btsc\b|\bvue-tsc\b|\bng\s+build\b/,
    architecture: /\bfallow\b|\bknip\b|\bdepcruise\b|dependency-cruiser/,
    tests: /\bvitest\b|\bjest\b|node\s+--test|\bplaywright\s+test\b/,
  };
  const missingStages = Object.entries(stages).filter(([, re]) => !re.test(expanded)).map(([name]) => name);
  add('TS-07', check && missingStages.length === 0 ? 'PASS' : 'FAIL', '`check` runs format check, lint, typecheck, architecture and tests',
    check ? (missingStages.length ? `missing: ${missingStages.join(', ')}` : '') : 'missing');

  const tsVersion = installedVersion('typescript') ?? deps.typescript ?? '';
  const major = Number.parseInt(String(tsVersion).replace(/^[^\d]*/, ''), 10);
  add('TS-08', major >= 7 ? 'PASS' : major === 6 ? 'WARN' : 'FAIL', 'TypeScript 7+ (6 allowed while a tool needs the TS 6 API)', tsVersion || 'not installed');

  const { options, source } = effectiveTsconfig(facts);
  for (const [flag, severity] of Object.entries(STRICT_FLAGS)) {
    if (flag === 'erasableSyntaxOnly' && fwExempt) continue;
    const on = options[flag] === true;
    add('TS-09', on ? 'PASS' : severity, `tsconfig ${flag}: true`, on ? '' : `${String(options[flag] ?? 'unset')} (${source})`);
  }
  const typesSet = Array.isArray(options.types);
  add('TS-10', typesSet ? 'PASS' : 'WARN', 'tsconfig `types` listed explicitly', typesSet ? options.types.join(', ') : 'unset');

  const typeAware = /"typeAware"\s*:\s*true|--type-aware/.test(lintText + JSON.stringify(scripts)) ||
    /projectService|recommendedTypeChecked|strictTypeChecked/.test(lintText) ||
    /"noFloatingPromises"\s*:\s*"(error|warn)"|"types"\s*:\s*"all"/.test(lintText);
  add('TS-11', facts.configs.lint && typeAware ? 'PASS' : 'FAIL', 'Type-aware linting enabled', facts.configs.lint ?? 'no lint config');
  const missingRules = REQUIRED_LINT_RULES.filter((names) => !names.some((n) => lintText.includes(n))).map((n) => n.join('/'));
  const isBiome = /biome\.jsonc?$/.test(facts.configs.lint ?? '');
  if (isBiome && !/no-async-foreach/.test(lintText)) missingRules.push('plugin no-async-foreach.grit');
  add('TS-12', missingRules.length === 0 ? 'PASS' : 'FAIL', 'Required lint rules configured', missingRules.join(', ') || 'ok');
  add('TS-13', facts.configs.format ? 'PASS' : 'FAIL', 'Formatter configured', facts.configs.format ?? 'missing');

  const archText = facts.configs.architecture ? read(facts.configs.architecture) : '';
  add('TS-14', facts.configs.architecture ? 'PASS' : 'FAIL', 'Dead-code / architecture tool configured', facts.configs.architecture ?? 'missing');
  add('TS-15', /boundaries|forbidden|zones/.test(archText) ? 'PASS' : 'FAIL', 'Module boundaries enforced (public index only)', archText ? '' : 'missing');

  const hooksText = facts.configs.gitHooks === '.husky' ? 'pre-commit pre-push' : read(facts.configs.gitHooks ?? '');
  add('TS-16', /pre-commit/.test(hooksText) && /pre-push/.test(hooksText) ? 'PASS' : 'FAIL', 'Git hooks: pre-commit + pre-push', facts.configs.gitHooks ?? 'missing');
  const installedHook = read('.git/hooks/pre-commit');
  if (facts.configs.gitHooks && exists('.git')) {
    add('TS-25', /lefthook|husky/.test(installedHook) ? 'PASS' : 'WARN', 'Git hooks installed in this clone',
      installedHook ? '' : 'run `pnpm exec lefthook install` (pnpm may skip lifecycle scripts)');
  }

  let ciText = '';
  if (exists('.github/workflows')) {
    for (const f of fs.readdirSync(path.join(root, '.github/workflows'))) ciText += read(`.github/workflows/${f}`);
  }
  for (const f of ['.gitlab-ci.yml', 'bitbucket-pipelines.yml', 'azure-pipelines.yml', 'Jenkinsfile']) ciText += read(f);
  add('TS-17', /\b(run|pnpm|npm|yarn|bun)\b[^\n]*\bcheck\b/.test(ciText) ? 'PASS' : 'FAIL', 'CI runs `check`', facts.ci.join(', ') || 'no CI');
  add('TS-18', /frozen-lockfile|npm ci\b|--immutable/.test(ciText) ? 'PASS' : 'WARN', 'CI installs with a frozen lockfile');

  const settings = read('.claude/settings.json');
  add('TS-19', facts.configs.guard && /guard\.mjs/.test(settings) ? 'PASS' : 'FAIL', 'Agent guard hook installed and wired', facts.configs.guard ? 'settings not wired' : 'missing');
  add('TS-20', /(^|\n)\/?node_modules\/?(\n|$)/.test(read('.gitignore')) ? 'PASS' : 'FAIL', '.gitignore excludes node_modules (linters scan everything otherwise)');

  const files = walk('');
  const envOffenders = files.filter((f) => !/(^|\/)env\.ts$|\.config\.(ts|mts)$|\.test\.|\.spec\./.test(f) && /\bprocess\.env\b/.test(read(f)));
  add('TS-21', envOffenders.length === 0 ? 'PASS' : 'FAIL', 'process.env only in the validated env module', envOffenders.slice(0, 5).join(', '));
  const suppressionRe = /@ts-(ignore|nocheck)|(eslint|oxlint)-disable(?![^\n]*\s--\s)|biome-ignore(-all|-start)?\s+lint\/[\w/]+\s*(\*\/)?\s*$|\bas\s+any\b|\bas\s+unknown\s+as\b/gm;
  const suppressions = files.reduce((n, f) => n + (read(f).match(suppressionRe)?.length ?? 0), 0);
  add('TS-22', suppressions === 0 ? 'PASS' : 'WARN', 'No unexplained suppressions or `any` casts (ratchet to 0)', `${suppressions} found in ${files.length} files`);
  const defaultExports = files.filter((f) => !/(^|\/)(app|pages)\/|\.config\.|\.stories\./.test(f) && /^export default\b/m.test(read(f)));
  add('TS-23', defaultExports.length === 0 ? 'PASS' : 'WARN', 'Named exports only (framework files exempt)', defaultExports.slice(0, 5).join(', '));
  const dts = walkDts('');
  const resetOk = dts.some((f) => /parse\(text: string[^)]*\)[^;]*:\s*unknown/.test(read(f)) && /json\(\):\s*Promise<unknown>/.test(read(f)));
  const unsafeRules = /no-unsafe-member-access|no-unsafe-assignment/.test(lintText);
  add('TS-24', resetOk || unsafeRules ? 'PASS' : isBiome ? 'FAIL' : 'WARN',
    '`JSON.parse` / `.json()` return `unknown` (src/types/reset.d.ts) so `any` cannot leak in',
    resetOk ? '' : unsafeRules ? 'covered by no-unsafe-* lint rules' : 'missing reset.d.ts');
  return results;
}

function expandScript(command, seen = new Set()) {
  let out = command;
  for (const m of command.matchAll(/\b(?:pnpm|npm|yarn|bun)(?:\s+run)?\s+([\w:.-]+)/g)) {
    const name = m[1];
    if (scripts[name] && !seen.has(name)) {
      seen.add(name);
      out += ` ${expandScript(scripts[name], seen)}`;
    }
  }
  return out;
}

function walkDts(dir, out = [], depth = 0) {
  if (depth > 6) return out;
  let entries = [];
  try {
    entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (['node_modules', 'dist', '.git', '.agents', '.claude'].includes(e.name)) continue;
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) walkDts(rel, out, depth + 1);
    else if (e.name.endsWith('.d.ts')) out.push(rel);
  }
  return out;
}

// ---------- output ----------

if (!fs.existsSync(path.join(root, 'package.json'))) {
  process.stderr.write(`No package.json in ${root}\n`);
  process.exit(2);
}

const facts = detect();
if (mode === 'detect') {
  process.stdout.write(asJson ? `${JSON.stringify(facts, null, 2)}\n` : `${JSON.stringify(facts, null, 2)}\n`);
  process.exit(0);
}
if (mode !== 'audit') {
  process.stderr.write('Usage: ts-standard.mjs <detect|audit> [dir] [--json]\n');
  process.exit(2);
}

const results = audit(facts);
const failed = results.filter((r) => r.status === 'FAIL').length;
const warned = results.filter((r) => r.status === 'WARN').length;
if (asJson) {
  process.stdout.write(`${JSON.stringify({ facts, results, failed, warned }, null, 2)}\n`);
} else {
  process.stdout.write(`TypeScript standard audit: ${facts.name} (profile: ${facts.profile})\n\n`);
  for (const r of results) {
    process.stdout.write(`${r.status.padEnd(4)}  ${r.id}  ${r.check}${r.detail ? `  — ${r.detail}` : ''}\n`);
  }
  process.stdout.write(`\n${failed} FAIL, ${warned} WARN, ${results.length - failed - warned} PASS\n`);
}
process.exit(failed > 0 ? 1 : 0);
