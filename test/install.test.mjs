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
    const skill = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.appendFileSync(skill, '\nLOCAL_EDIT_DO_NOT_LOSE\n');

    const result = runInstall(pkg, ['--repo', pkg]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = fs.readFileSync(skill, 'utf8');
    assert.match(body, /LOCAL_EDIT_DO_NOT_LOSE/);
    assert.equal(
      fs.existsSync(path.join(pkg, '.agents', 'skills', 'setup-guardrails', 'SKILL.md')),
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
    const skill = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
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
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'setup-guardrails', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const destSkillDir = path.join(project, '.agents', 'skills', 'setup-guardrails');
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
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const destSkillDir = path.join(project, '.agents', 'skills', 'engineering-handoff');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(
      fs.existsSync(path.join(destSkillDir, '..', '.engineering-handoff.install-tmp')),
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
    const destSkillDir = path.join(skillsDir, 'engineering-handoff');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project], {
      nodeArgs: preloadFailingStagedRenames(root, Infinity),
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /EPERM/);
    assert.equal(fs.readFileSync(path.join(destSkillDir, 'PRECIOUS.md'), 'utf8'), 'do-not-lose\n');
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-handoff.install-tmp')), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-handoff.install-old')), false);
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
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const skillsDir = path.join(project, '.agents', 'skills');
    const parked = path.join(skillsDir, '.engineering-handoff.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.notEqual(result.status, 0);
    const restored = path.join(skillsDir, 'engineering-handoff', 'PRECIOUS.md');
    assert.equal(fs.readFileSync(restored, 'utf8'), 'do-not-lose\n');
    assert.equal(fs.existsSync(parked), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-handoff.install-tmp')), false);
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
    const parked = path.join(skillsDir, '.engineering-handoff.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const preload = path.join(root, 'block-live-rename.mjs');
    fs.writeFileSync(
      preload,
      `import fs from 'node:fs';
const realRenameSync = fs.renameSync;
fs.renameSync = (from, to) => {
  const target = String(to);
  if (target.endsWith('engineering-handoff') && !target.includes('.install-')) {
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
    assert.equal(fs.existsSync(path.join(skillsDir, 'engineering-handoff')), false);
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
    const blocked = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.chmodSync(blocked, 0);
    locked.push(blocked);

    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-handoff');
    const parked = path.join(skillsDir, '.engineering-handoff.install-old');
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
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const skillsDir = path.join(project, '.agents', 'skills');
    const parked = path.join(skillsDir, '.engineering-handoff.install-old');
    fs.mkdirSync(parked, { recursive: true });
    fs.writeFileSync(path.join(parked, 'PRECIOUS.md'), 'do-not-lose\n');

    const result = runInstall(pkg, ['--repo', project]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    const installed = path.join(skillsDir, 'engineering-handoff', 'SKILL.md');
    assert.match(fs.readFileSync(installed, 'utf8'), /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(skillsDir, 'engineering-handoff', 'PRECIOUS.md')), false);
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
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');

    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-handoff');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'LIVE.md'), 'live\n');
    fs.mkdirSync(path.join(skillsDir, '.engineering-handoff.install-old'), { recursive: true });
    fs.writeFileSync(path.join(skillsDir, '.engineering-handoff.install-old', 'PRECIOUS.md'), 'old\n');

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
    const sourceSkill = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.appendFileSync(sourceSkill, '\nSOURCE_MARKER\n');
    const skillsDir = path.join(project, '.agents', 'skills');
    const destSkillDir = path.join(skillsDir, 'engineering-handoff');
    fs.mkdirSync(destSkillDir, { recursive: true });
    fs.writeFileSync(path.join(destSkillDir, 'SKILL.md'), 'OLD_CONTENT\n');

    const result = runInstall(pkg, ['--repo', project], {
      nodeArgs: preloadFailingStagedRenames(root, 2),
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf8'), /SOURCE_MARKER/);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-handoff.install-tmp')), false);
    assert.equal(fs.existsSync(path.join(skillsDir, '.engineering-handoff.install-old')), false);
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
    assert.equal(fs.existsSync(path.join(home, '.agents', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.cursor', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'config', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'antigravity', 'skills')), false);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'skills')), false);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'commands', 'setup-guardrails.toml')), true);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'GEMINI.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.codex', 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.claude', 'CLAUDE.md')), true);
    assert.equal(fs.existsSync(path.join(home, '.agents', 'AGENTS.md')), true);

    const cmdToml = fs.readFileSync(path.join(home, '.gemini', 'commands', 'setup-guardrails.toml'), 'utf8');
    assert.match(cmdToml, /^description = "Use only when the user asks to set up guardrails/m);
    assert.match(cmdToml, /^prompt = "Activate and follow the `setup-guardrails` skill/m);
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

    const handoffPath = path.join(pkg, '.agents', 'skills', 'engineering-handoff', 'SKILL.md');
    fs.writeFileSync(
      handoffPath,
      '---\r\nname: engineering-handoff\r\ndescription: "Use for CRLF final-key frontmatter check."\r\n---\r\n\r\n# Handoff\r\n',
      'utf8',
    );

    const result = runInstall(pkg, ['--repo', project, '--compat']);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(fs.existsSync(path.join(project, '.agents', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.claude', 'skills', 'setup-guardrails', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'skills')), false);
    assert.equal(fs.existsSync(path.join(project, '.gemini', 'commands', 'setup-guardrails.toml')), true);
    assert.equal(fs.existsSync(path.join(project, 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(project, 'GEMINI.md')), true);

    const handoffToml = fs.readFileSync(
      path.join(project, '.gemini', 'commands', 'engineering-handoff.toml'),
      'utf8',
    );
    assert.match(handoffToml, /^description = "Use for CRLF final-key frontmatter check\."$/m);
    assert.match(handoffToml, /read `\.agents\/skills\/engineering-handoff\/SKILL\.md`/);

    const agentsMd = fs.readFileSync(path.join(project, 'AGENTS.md'), 'utf8');
    const geminiMd = fs.readFileSync(path.join(project, 'GEMINI.md'), 'utf8');
    assert.match(geminiMd, /Installed from/);
    assert.match(
      agentsMd,
      /Re-install: `npx github:razvantomegea\/agentic-engineering --repo \. --compat`/,
    );
    assert.equal(geminiMd, agentsMd);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const OWNED = '---\nname: x\nmetadata:\n  author: Razvan Tomgea\n---\n';

function writeSkill(root, name, body) {
  fs.mkdirSync(path.join(root, name), { recursive: true });
  fs.writeFileSync(path.join(root, name, 'SKILL.md'), body);
}

test('user install deletes retired skills and commands, and keeps skills from other authors', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-retired-user-'));
  try {
    const pkg = path.join(root, 'pkg');
    const home = path.join(root, 'home');
    copyPackage(pkg);
    const skillRoots = ['.agents/skills', '.claude/skills', '.cursor/skills', '.gemini/config/skills'].map(
      (dir) => path.join(home, dir),
    );
    for (const skills of skillRoots) {
      writeSkill(skills, 'plan-change', OWNED);
      writeSkill(skills, 'retro', '---\nname: retro\n---\nfrom another author\n');
      writeSkill(skills, 'my-own-skill', OWNED);
    }
    writeSkill(skillRoots[0], 'ship-change', OWNED);
    fs.symlinkSync(path.join(skillRoots[0], 'ship-change'), path.join(skillRoots[1], 'ship-change'));
    const commands = path.join(home, '.gemini', 'commands');
    fs.mkdirSync(commands, { recursive: true });
    fs.writeFileSync(
      path.join(commands, 'plan-change.toml'),
      'prompt = "Activate and follow the `plan-change` skill"\n',
    );
    fs.writeFileSync(path.join(commands, 'retro.toml'), 'prompt = "my own retro"\n');

    const result = runInstall(pkg, ['--user'], { home });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    for (const skills of skillRoots) {
      assert.equal(fs.existsSync(path.join(skills, 'plan-change')), false, skills);
      assert.equal(fs.existsSync(path.join(skills, 'retro', 'SKILL.md')), true, skills);
      assert.equal(fs.existsSync(path.join(skills, 'my-own-skill', 'SKILL.md')), true, skills);
      assert.equal(fs.lstatSync(path.join(skills, 'ship-change'), { throwIfNoEntry: false }), undefined);
    }
    assert.equal(fs.existsSync(path.join(commands, 'plan-change.toml')), false);
    assert.equal(fs.existsSync(path.join(commands, 'retro.toml')), true);
    assert.match(result.stdout, /Kept .*retro.*not from agentic-engineering/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('repo install deletes retired skills from the project', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-retired-repo-'));
  try {
    const pkg = path.join(root, 'pkg');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    for (const dir of ['.agents', '.claude']) {
      writeSkill(path.join(project, dir, 'skills'), 'review-change', OWNED);
    }

    const result = runInstall(pkg, ['--repo', project]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(fs.existsSync(path.join(project, '.agents', 'skills', 'review-change')), false);
    assert.equal(fs.existsSync(path.join(project, '.claude', 'skills', 'review-change')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('install prints the download command for the scope and does not run it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-download-'));
  try {
    const pkg = path.join(root, 'pkg');
    const home = path.join(root, 'home');
    const project = path.join(root, 'project');
    copyPackage(pkg);
    fs.mkdirSync(home);
    fs.mkdirSync(project);

    const user = runInstall(pkg, ['--user'], { home });
    const repo = runInstall(pkg, ['--repo', project]);

    assert.match(user.stdout, /npx skills@latest add mattpocock\/skills --global --skill grill-with-docs /);
    assert.match(repo.stdout, /npx skills@latest add mattpocock\/skills --skill grill-with-docs /);
    assert.equal(fs.existsSync(path.join(home, '.agents', 'skills', 'implement')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
