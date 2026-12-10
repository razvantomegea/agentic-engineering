import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function copyPackage(dest) {
  fs.cpSync(path.join(repoRoot, 'bin'), path.join(dest, 'bin'), { recursive: true });
  fs.cpSync(path.join(repoRoot, 'AGENTS.md'), path.join(dest, 'AGENTS.md'));
  fs.cpSync(path.join(repoRoot, 'CREDITS.md'), path.join(dest, 'CREDITS.md'));
  fs.cpSync(path.join(repoRoot, 'package.json'), path.join(dest, 'package.json'));
  fs.cpSync(path.join(repoRoot, '.agents'), path.join(dest, '.agents'), { recursive: true });
}

function runInstall(pkg, args, { home, nodeArgs = [] } = {}) {
  const env = { ...process.env };
  if (home) {
    env.HOME = home;
    env.USERPROFILE = home;
  }
  return spawnSync(process.execPath, [...nodeArgs, path.join(pkg, 'bin', 'install.mjs'), ...args], {
    cwd: pkg,
    env,
    encoding: 'utf8',
  });
}

// Simulates a Windows watcher/antivirus lock: renaming a staged copy into place
// fails with EPERM for the first `failures` attempts.
function preloadFailingStagedRenames(root, failures) {
  const preload = path.join(root, 'fail-staged-renames.mjs');
  fs.writeFileSync(
    preload,
    `import fs from 'node:fs';
const realRenameSync = fs.renameSync;
let remainingFailures = ${failures};
fs.renameSync = (from, to) => {
  if (remainingFailures > 0 && String(from).endsWith('.install-tmp')) {
    remainingFailures -= 1;
    throw Object.assign(new Error('EPERM: simulated lock, rename ' + from), { code: 'EPERM' });
  }
  return realRenameSync(from, to);
};
`,
  );
  return ['--import', pathToFileURL(preload).href];
}

test('installing into the package root keeps skill sources', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-self-'));
  try {
    const pkg = path.join(root, 'pkg');
    copyPackage(pkg);
    const skill = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.appendFileSync(skill, '\nLOCAL_EDIT_DO_NOT_LOSE\n');

    const result = runInstall(pkg, ['--repo', pkg]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = fs.readFileSync(skill, 'utf8');
    assert.match(body, /LOCAL_EDIT_DO_NOT_LOSE/);
    assert.equal(
      fs.existsSync(path.join(pkg, '.agents', 'skills', 'ship-change', 'SKILL.md')),
      true,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('user install through a symlinked skills tree does not delete package skills', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-link-'));
  try {
    const pkg = path.join(root, 'pkg');
    const home = path.join(root, 'home');
    copyPackage(pkg);
    fs.mkdirSync(home);
    fs.symlinkSync(path.join(pkg, '.agents'), path.join(home, '.agents'));
    const skill = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.appendFileSync(skill, '\nLOCAL_EDIT_DO_NOT_LOSE\n');

    const result = runInstall(pkg, ['--user'], { home });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(skill, 'utf8'), /LOCAL_EDIT_DO_NOT_LOSE/);
    assert.equal(fs.existsSync(path.join(home, '.codex', 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'CLAUDE.md')), true);
    const claudeMd = fs.readFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'utf8');
    assert.match(claudeMd, /^@~\/\.agents\/AGENTS\.md$/m);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('repo install replaces a different tree and keeps package sources', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-repo-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'diagnose-bug', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const destSkillDir = path.join(project, '.agents', 'skills', 'diagnose-bug');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'SKILL.md'), 'OLD_CONTENT\n');
    fs.writeFileSync(path.join(destSkillDir, 'LOCAL_ONLY.md'), 'precious\n');
    fs.mkdirSync(path.join(project, '.agents', 'skills', 'custom-skill'), { recursive: true });
    fs.writeFileSync(path.join(project, '.agents', 'skills', 'custom-skill', 'KEEP.md'), 'keep\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(sourceSkill, 'utf8'), /SOURCE_MARKER/);
    const installed = fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf8');
    assert.match(installed, /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(destSkillDir, 'LOCAL_ONLY.md')), false);
    assert.equal(
      fs.readFileSync(path.join(project, '.agents', 'skills', 'custom-skill', 'KEEP.md'), 'utf8'),
      'keep\n',
    );
    const repoAgentsMd = fs.readFileSync(path.join(project, 'AGENTS.md'), 'utf8');
    assert.match(repoAgentsMd, /Re-install: `npx github:razvantomegea\/agentic-engineering --repo \.`/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a failed skill copy leaves the existing destination in place', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-fail-'));
  const locked = [];
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const destSkillDir = path.join(project, '.agents', 'skills', 'engineering-copilot');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(
      fs.existsSync(path.join(destSkillDir, '..', '.engineering-copilot.install-tmp')),
      false,
    );
  } finally {
    for (const file of locked) {
      fs.chmodSync(file, 0o644);
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a staged copy that cannot be renamed into place restores the existing destination', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-rename-fail-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-copilot');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project], {
      nodeArgs: preloadFailingStagedRenames(root, Infinity),
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /EPERM/);
    assert.equal(fs.readFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-copilot.install-tmp')), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-copilot.install-old')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a parked skill survives a retry whose copy fails', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-parked-copy-'));
  const locked = [];
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const skillsDir = path.join(project, '.agents', 'skills');
    const parked = path.join(skillsDir, '.engineering-copilot.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.notEqual(result.status, 0);
    const restored = path.join(skillsDir, 'engineering-copilot', 'PRECIOUS.md');
    assert.equal(fs.readFileSync(restored, 'utf8'), 'do-not-lose\n');
    assert.equal(fs.existsSync(parked), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-copilot.install-tmp')), false);
  } finally {
    for (const file of locked) {
      fs.chmodSync(file, 0o644);
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a parked skill is not deleted when it cannot be moved back', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-parked-lock-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const skillsDir = path.join(project, '.agents', 'skills');
    const parked = path.join(skillsDir, '.engineering-copilot.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const preload = path.join(root, 'block-live-rename.mjs');
    fs.writeFileSync(
      preload,
      `import fs from 'node:fs';
const realRenameSync = fs.renameSync;
fs.renameSync = (from, to) => {
  const target = String(to);
  if (target.endsWith('engineering-copilot') && !target.includes('.install-')) {
    throw Object.assign(new Error('EPERM: simulated lock, rename ' + target), { code: 'EPERM' });
  }
  return realRenameSync(from, to);
};
`,
    );

    const result = runInstall(pkg, ['--repo', project], {
      nodeArgs: ['--import', pathToFileURL(preload).href],
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /EPERM/);
    assert.ok(result.stderr.includes(parked), result.stderr);
    assert.equal(fs.readFileSync(path.join(parked, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(fs.existsSync(path.join(skillsDir, 'engineering-copilot')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a backup beside a live skill survives a failed retry', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-both-fail-'));
  const locked = [];
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-copilot');
    const parked = path.join(skillsDir, '.engineering-copilot.install-old');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'LIVE.md'), 'live\n');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(path.join(destSkillDir, 'LIVE.md'), 'utf8'), 'live\n');
    assert.equal(fs.readFileSync(path.join(parked, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(
      fs.readdirSync(skillsDir).some((name) => name.includes('.install-kept-')),
      false,
    );
  } finally {
    for (const file of locked) {
      fs.chmodSync(file, 0o644);
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a parked skill is replaced when the retry succeeds', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-parked-ok-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const skillsDir = path.join(project, '.agents', 'skills');
    const parked = path.join(skillsDir, '.engineering-copilot.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    const installed = path.join(skillsDir, 'engineering-copilot', 'SKILL.md');
    assert.match(fs.readFileSync(installed, 'utf8'), /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(skillsDir, 'engineering-copilot', 'PRECIOUS.md')), false);
    assert.equal(
      fs.readdirSync(skillsDir).some((name) => name.includes('.install-')),
      false,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a backup beside a live skill is removed only after a successful install', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-both-ok-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-copilot');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'LIVE.md'), 'live\n');
    fs.mkdirSync(path.join(skillsDir, '.engineering-copilot.install-old'), { recursive: true });
    fs.writeFileSync(path.join(skillsDir, '.engineering-copilot.install-old', 'PRECIOUS.md'), 'old\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf8'), /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(destSkillDir, 'LIVE.md')), false);
    assert.equal(
      fs.readdirSync(skillsDir).some((name) => name.includes('.install-')),
      false,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a briefly locked destination is retried and installed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-rename-retry-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');
    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-copilot');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'SKILL.md'), 'OLD_CONTENT\n');

    const result = runInstall(pkg, ['--repo', project], {
      nodeArgs: preloadFailingStagedRenames(root, 2),
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf8'), /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-copilot.install-tmp')), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-copilot.install-old')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('user install with --compat writes antigravity config skills and gemini slash commands', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-compat-user-'));
  try {
    const pkg = path.join(root, 'pkg');
    const home = path.join(root, 'home');
    copyPackage(pkg);
    fs.mkdirSync(home);

    const canonicalResult = runInstall(pkg, ['--user'], { home });
    assert.equal(canonicalResult.status, 0, canonicalResult.stderr || canonicalResult.stdout);
    assert.match(
      fs.readFileSync(path.join(home, '.agents', 'AGENTS.md'), 'utf8'),
      /Re-install: `npx github:razvantomegea\/agentic-engineering --user`/,
    );
    assert.match(
      fs.readFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'utf8'),
      /written by `npx github:razvantomegea\/agentic-engineering --user`/,
    );

    const result = runInstall(pkg, ['--user', '--compat'], { home });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(fs.existsSync(path.join(home, '.agents', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.agents', 'skills', 'caveman', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'skills', 'caveman', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.cursor', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'config', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'config', 'skills', 'caveman', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'config', 'skills', 'tutor-me', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'antigravity', 'skills')), false);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'skills')), false);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'commands', 'ship-change.toml')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'commands', 'caveman.toml')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'commands', 'tutor-me.toml')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'GEMINI.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.codex', 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'CLAUDE.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.agents', 'AGENTS.md')), true);

    const cmdToml = fs.readFileSync(path.join(home, '.gemini', 'commands', 'ship-change.toml'), 'utf8');
    assert.match(cmdToml, /^description = "Use when starting a ticket/m);
    assert.match(cmdToml, /^prompt = "Activate and follow the `ship-change` skill/m);
    assert.equal(cmdToml.includes('{{args}}'), false);
    assert.equal(cmdToml.includes('!{'), false);
    assert.equal(cmdToml.includes('@{'), false);

    const geminiMd = fs.readFileSync(path.join(home, '.gemini', 'GEMINI.md'), 'utf8');
    assert.match(geminiMd, /User-level install/);
    assert.match(geminiMd, /\.gemini[\\/]GEMINI\.md/);
    assert.match(
      geminiMd,
      /Re-install: `npx github:razvantomegea\/agentic-engineering --user --compat`/,
    );
    const claudeCompatMd = fs.readFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'utf8');
    assert.match(
      claudeCompatMd,
      /written by `npx github:razvantomegea\/agentic-engineering --user --compat`/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('repo install with --compat writes claude skills, gemini slash commands, and GEMINI.md', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-compat-repo-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    fs.mkdirSync(project);

    const copilotPath = path.join(pkg, '.agents', 'skills', 'engineering-copilot', 'SKILL.md');
    fs.writeFileSync(
      copilotPath,
      '---\r\nname: engineering-copilot\r\ndescription: "Use for CRLF final-key frontmatter check."\r\n---\r\n\r\n# Copilot\r\n',
      'utf8',
    );

    const result = runInstall(pkg, ['--repo', project, '--compat']);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(fs.existsSync(path.join(project, '.agents', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.agents', 'skills', 'caveman', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.claude', 'skills', 'ship-change', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.claude', 'skills', 'caveman', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'skills')), false);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'commands', 'ship-change.toml')), true);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'commands', 'caveman.toml')), true);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'commands', 'tutor-me.toml')), false);
    assert.equal(fs.existsSync(path.join(project, 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(project, 'GEMINI.md')), true);

    const copilotToml = fs.readFileSync(
      path.join(project, '.gemini', 'commands', 'engineering-copilot.toml'),
      'utf8',
    );
    assert.match(copilotToml, /^description = "Use for CRLF final-key frontmatter check\."$/m);
    assert.match(copilotToml, /read `\.agents\/skills\/engineering-copilot\/SKILL\.md`/);

    const agentsMd = fs.readFileSync(path.join(project, 'AGENTS.md'), 'utf8');
    const geminiMd = fs.readFileSync(path.join(project, 'GEMINI.md'), 'utf8');
    assert.match(geminiMd, /Installed from/);
    assert.match(
      agentsMd,
      /Re-install: `npx github:razvantomegea\/agentic-engineering --repo \. --compat`/,
    );
    assert.equal(geminiMd, agentsMd);

    const extrasResult = runInstall(pkg, ['--repo', project, '--with-extras', '--compat']);
    assert.equal(extrasResult.status, 0, extrasResult.stderr || extrasResult.stdout);
    assert.match(
      fs.readFileSync(path.join(project, 'GEMINI.md'), 'utf8'),
      /Re-install: `npx github:razvantomegea\/agentic-engineering --repo \. --with-extras --compat`/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('caveman Apache-2.0 license and notices ship in package metadata, CREDITS.md, and every installed copy', async (t) => {
  await t.test('package.json includes CREDITS.md and CREDITS.md carries full Apache-2.0 text', () => {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
    assert.ok(pkgJson.files.includes('CREDITS.md'), 'package.json files must include CREDITS.md');

    const credits = fs.readFileSync(path.join(repoRoot, 'CREDITS.md'), 'utf8');
    assert.match(credits, /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/);
    assert.match(credits, /END OF TERMS AND CONDITIONS/);
  });

  await t.test('installed copies (--repo, --user, --compat) include caveman/LICENSE with notices and full Apache-2.0 + MIT terms', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-caveman-license-'));
    try {
      const pkg = path.join(root, 'pkg');
      const home = path.join(root, 'home');
      const repoDefault = path.join(root, 'repo-default');
      const repoCompat = path.join(root, 'repo-compat');
      copyPackage(pkg);
      fs.mkdirSync(home);
      fs.mkdirSync(repoDefault);
      fs.mkdirSync(repoCompat);

      assert.equal(runInstall(pkg, ['--repo', repoDefault]).status, 0);
      assert.equal(runInstall(pkg, ['--repo', repoCompat, '--compat']).status, 0);
      assert.equal(runInstall(pkg, ['--user', '--compat'], { home }).status, 0);

      const expectedSkillDirs = [
        path.join(repoDefault, '.agents', 'skills', 'caveman'),
        path.join(repoCompat, '.agents', 'skills', 'caveman'),
        path.join(repoCompat, '.claude', 'skills', 'caveman'),
        path.join(home, '.agents', 'skills', 'caveman'),
        path.join(home, '.claude', 'skills', 'caveman'),
        path.join(home, '.cursor', 'skills', 'caveman'),
        path.join(home, '.gemini', 'config', 'skills', 'caveman'),
      ];

      for (const dir of expectedSkillDirs) {
        assert.equal(fs.existsSync(path.join(dir, 'SKILL.md')), true, `missing SKILL.md in ${dir}`);
        const licensePath = path.join(dir, 'LICENSE');
        assert.equal(fs.existsSync(licensePath), true, `missing LICENSE in ${dir}`);
        const licenseText = fs.readFileSync(licensePath, 'utf8');
        assert.match(licenseText, /Copyright 2026 Julius Brussee/);
        assert.match(licenseText, /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/);
        assert.match(licenseText, /END OF TERMS AND CONDITIONS/);
        assert.match(licenseText, /MIT License/);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
