import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluate, loadConfig } from '../.agents/skills/setup-guardrails/scripts/guard.mjs';

const guardPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../.agents/skills/setup-guardrails/scripts/guard.mjs',
);
const config = loadConfig();
const posixRoot = '/work/app';
const winRoot = 'C:\\work\\app';

function bash(command, root = posixRoot) {
  return evaluate({ tool_name: 'Bash', tool_input: { command }, cwd: root }, { root, config });
}
function rule(result) {
  return result?.rule ?? null;
}

test('blocks dangerous git and publish commands', () => {
  const cases = {
    'git push origin main': 'git-push',
    'git -C . push': 'git-push',
    'git commit --no-verify -m x': 'no-verify',
    'npm install --force': 'force',
    'git reset --hard HEAD~1': 'git-reset-hard',
    'git clean -fd': 'git-clean-force',
    'git branch -D feature': 'git-branch-delete',
    'git checkout .': 'git-checkout-all',
    'git checkout -- .': 'git-checkout-all',
    'git restore .': 'git-restore-all',
    'pnpm publish': 'publish',
    'cargo publish --dry-run': 'publish',
    'twine upload dist/*': 'publish',
    'npx prisma migrate deploy': 'migration',
    'uv run alembic upgrade head': 'migration',
  };
  for (const [command, expected] of Object.entries(cases)) {
    assert.equal(rule(bash(command)), expected, command);
  }
});

test('allows everyday commands', () => {
  for (const command of [
    'git status',
    'git diff --merge-base main',
    'git commit -m "push the button"',
    'git checkout -b feature',
    'git restore src/a.ts',
    'npm test',
    'cat README.md',
    'cat .env.example',
    'prisma migrate dev --create-only',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('blocks printing env and key files', () => {
  for (const command of ['cat .env', 'cat config/.env.local', 'type .env', 'Get-Content .env.production', 'head -n 5 server.pem']) {
    assert.equal(rule(bash(command)), 'print-env', command);
  }
});

test('recursive force delete is limited to build and temp dirs', () => {
  assert.equal(bash('rm -rf node_modules dist'), null);
  assert.equal(bash('rm -rf packages/web/.next'), null);
  assert.equal(bash('rm -rf dist/*'), null);
  assert.equal(bash(`rm -rf ${path.join(os.tmpdir(), 'scratch')}`), null);
  assert.equal(rule(bash('rm -rf src')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf /')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf .')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf *')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf dist/../src')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf ~/projects')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf $HOME')), 'recursive-delete');
  assert.equal(rule(bash('cd /tmp && rm -fr /work/app/src')), 'recursive-delete');
  assert.equal(bash('rm -r src/file.txt'), null, 'not forced');
});

test('PowerShell Remove-Item and Windows paths', () => {
  assert.equal(bash('Remove-Item -Recurse -Force node_modules', winRoot), null);
  assert.equal(bash('Remove-Item -Path C:\\work\\app\\dist -Recurse -Force', winRoot), null);
  assert.equal(rule(bash('Remove-Item -Recurse -Force src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -Path C:\\Users\\me -Recurse -Force', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('rm -Recurse -Force ..\\other', winRoot)), 'recursive-delete');
  assert.equal(bash('Remove-Item -Recurse old.txt', winRoot), null, 'not forced');
});

test('Read blocks secrets but not examples', () => {
  const read = (file_path) => evaluate({ tool_name: 'Read', tool_input: { file_path } }, { root: posixRoot, config });
  for (const file of ['/work/app/.env', '/work/app/.env.local', 'C:\\work\\app\\.env', '/home/u/.ssh/id_ed25519', 'certs/server.pem', 'tls.key']) {
    assert.equal(rule(read(file)), 'read-secret', file);
  }
  for (const file of ['/work/app/.env.example', '/home/u/.ssh/id_ed25519.pub', 'src/keyboard.ts', 'README.md']) {
    assert.equal(read(file), null, file);
  }
});

test('Edit/Write to guardrail files asks the human', () => {
  const write = (file_path, root = posixRoot) =>
    evaluate({ tool_name: 'Write', tool_input: { file_path, content: 'x' } }, { root, config });
  for (const file of [
    '/work/app/scripts/guard.mjs',
    '/work/app/scripts/guard.config.json',
    '/work/app/.claude/settings.json',
    '/work/app/.husky/pre-commit',
    '/work/app/.github/workflows/ci.yml',
    '/work/app/eslint-baseline.json',
    '/work/app/.pre-commit-config.yaml',
  ]) {
    assert.equal(rule(write(file)), 'protected-path', file);
  }
  assert.equal(rule(write('C:\\work\\app\\.github\\workflows\\ci.yml', winRoot)), 'protected-path');
  assert.equal(rule(write('c:/WORK/app/.husky/pre-push', winRoot)), 'protected-path');
  assert.equal(write('/work/app/src/index.ts'), null);
});

test('new suppressions without a reason are blocked', () => {
  const edit = (new_string, old_string = '') =>
    evaluate({ tool_name: 'Edit', tool_input: { file_path: '/work/app/src/a.ts', old_string, new_string } }, { root: posixRoot, config });
  const blocked = {
    '// @ts-ignore': 'suppression:ts-ignore',
    '// @ts-nocheck': 'suppression:ts-nocheck',
    '// eslint-disable-next-line no-console': 'suppression:eslint-disable',
    '/* eslint-disable */': 'suppression:eslint-disable',
    '// biome-ignore lint/style/noVar': 'suppression:biome-ignore',
    'x = f()  # type: ignore': 'suppression:type-ignore',
    'import os  # noqa': 'suppression:noqa',
    '#[allow(dead_code)]': 'suppression:rust-allow',
    '#![allow(clippy::all)]': 'suppression:rust-allow',
    'int x; // NOLINT': 'suppression:nolint',
    "it.only('a', () => {})": 'suppression:test-only',
    "describe.skip('a', () => {})": 'suppression:test-skip',
    '@pytest.mark.skip': 'suppression:pytest-skip',
    '#[ignore]': 'suppression:rust-ignore',
  };
  for (const [line, expected] of Object.entries(blocked)) {
    assert.equal(rule(edit(line)), expected, line);
  }
  for (const line of [
    '// @ts-expect-error -- upstream types are wrong, see #12',
    '// eslint-disable-next-line no-console -- CLI output',
    '// biome-ignore lint/style/noVar: legacy global',
    'x = f()  # type: ignore[arg-type]',
    'import os  # noqa: F401',
    '#[expect(dead_code, reason = "used by FFI")]',
    'int x; // NOLINT(readability-magic-numbers) protocol constant',
    "@pytest.mark.skip(reason='flaky upstream')",
    '#[ignore = "needs network"]',
    "it('only works once', () => {})",
  ]) {
    assert.equal(edit(line), null, line);
  }
  assert.equal(edit('// @ts-ignore\nconst a = 2;', '// @ts-ignore\nconst a = 1;'), null, 'existing suppression is not new');
});

test('CLI exits 2 with the rule on stderr, 0 when allowed', () => {
  const run = (payload) =>
    spawnSync(process.execPath, [guardPath], { input: JSON.stringify(payload), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: posixRoot } });
  const blocked = run({ tool_name: 'Bash', tool_input: { command: 'git push' } });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /\[git-push\].*ask the human/);
  const allowed = run({ tool_name: 'Bash', tool_input: { command: 'npm test' } });
  assert.equal(allowed.status, 0);
  assert.equal(allowed.stderr, '');
  const garbage = spawnSync(process.execPath, [guardPath], { input: '{not json', encoding: 'utf8' });
  assert.equal(garbage.status, 2, 'unparseable input fails closed');
});

test('guard config is valid JSON with compilable patterns', () => {
  const raw = JSON.parse(fs.readFileSync(guardPath.replace(/guard\.mjs$/, 'guard.config.json'), 'utf8'));
  for (const r of [...raw.shell, ...raw.suppressions]) assert.doesNotThrow(() => new RegExp(r.pattern), r.id);
});

test('git global options before a destructive subcommand are still blocked', () => {
  const cases = {
    'git -C . reset --hard': 'git-reset-hard',
    'git -c core.x=y clean -fd': 'git-clean-force',
    'git --no-pager branch -D feature': 'git-branch-delete',
    'git -C sub checkout .': 'git-checkout-all',
    'git -C sub restore .': 'git-restore-all',
  };
  for (const [command, expected] of Object.entries(cases)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  assert.equal(bash('git -C . status'), null);
  assert.equal(bash('git -C . branch -d merged'), null);
});

test('recursive delete is found behind paths, wrappers and sh -c', () => {
  for (const command of [
    '/bin/rm -rf src',
    'sudo -u root rm -rf src',
    'env FOO=1 rm -rf src',
    'nice -n 10 command rm -rf src',
    'nohup rm -rf src',
    'find . -name x | xargs rm -rf',
    'sh -c "rm -rf src"',
    "bash -lc 'cd /tmp && rm -rf /work/app/src'",
    'zsh -c "true; rm -rf src"',
  ]) {
    assert.equal(rule(bash(command)), 'recursive-delete', command);
  }
  assert.equal(bash('sudo rm -rf dist'), null);
  assert.equal(bash('/usr/bin/rm -rf node_modules'), null);
  assert.equal(bash('bash -c "rm -rf dist"'), null);
});

test('a glob cannot widen a deletable name to its siblings', () => {
  assert.equal(rule(bash('rm -rf dist*')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf packages/web/.nex?')), 'recursive-delete');
  assert.equal(bash('rm -rf dist/*'), null);
});

test('POSIX containment is case-sensitive, Windows is not', () => {
  assert.equal(rule(bash('rm -rf /work/App/dist')), 'recursive-delete');
  assert.equal(bash('Remove-Item -Path C:\\WORK\\APP\\dist -Recurse -Force', winRoot), null);
});

test('relative delete targets follow cd, or are refused when cwd is unknown', () => {
  assert.equal(rule(bash('cd .. && rm -rf build')), 'recursive-delete');
  assert.equal(rule(bash('cd ~ && rm -rf dist')), 'recursive-delete');
  assert.equal(rule(bash('cd $DIR; rm -rf dist')), 'recursive-delete');
  assert.equal(bash('cd packages/web && rm -rf .next'), null);
  assert.equal(bash('cd ~ && rm -rf /work/app/dist'), null, 'absolute target needs no cwd');
});

test('a checkout inside the temp dir is not deletable through the temp allowance', () => {
  const root = path.join(os.tmpdir(), 'checkout');
  assert.equal(rule(bash(`rm -rf ${root}`, root)), 'recursive-delete');
  assert.equal(rule(bash(`rm -rf ${path.join(root, '.git')}`, root)), 'recursive-delete');
  assert.equal(rule(bash(`rm -rf ${path.dirname(root)}`, root)), 'recursive-delete');
  assert.equal(bash(`rm -rf ${path.join(root, 'dist')}`, root), null);
  assert.equal(bash(`rm -rf ${path.join(os.tmpdir(), 'scratch')}`, root), null);
});

test('input redirection from a secret file is blocked', () => {
  for (const command of ['cat <.env', 'wc -l < .env.local', 'node script.js 0<.env']) {
    assert.equal(rule(bash(command)), 'print-env', command);
  }
  assert.equal(bash('cat <.env.example'), null);
});

test('shell writes to guardrail files are blocked', () => {
  for (const command of [
    'echo x > scripts/guard.mjs',
    'echo x >>.claude/settings.json',
    'sed -i s/a/b/ scripts/guard.config.json',
    'cp /tmp/g.mjs scripts/guard.mjs',
    'mv a .husky/pre-commit',
    'tee .github/workflows/ci.yml',
    'cd scripts && echo x > guard.mjs',
    'Set-Content -Path scripts\\guard.mjs -Value x',
  ]) {
    assert.equal(rule(bash(command)), 'protected-path', command);
  }
  for (const command of ['cat scripts/guard.mjs', 'git diff scripts/guard.mjs', 'node scripts/guard.mjs < payload.json', 'sed -n 1p scripts/guard.mjs']) {
    assert.equal(bash(command), null, command);
  }
});

test('Edit/Write to a secret file is blocked', () => {
  for (const tool_name of ['Edit', 'Write']) {
    const result = evaluate({ tool_name, tool_input: { file_path: '/work/app/.env', content: 'A=1', old_string: 'A=0', new_string: 'A=1' } }, { root: posixRoot, config });
    assert.equal(rule(result), 'write-secret', tool_name);
  }
});

test('an extra copy of an existing suppression is new', () => {
  const edit = (new_string, old_string) =>
    evaluate({ tool_name: 'Edit', tool_input: { file_path: '/work/app/src/a.ts', old_string, new_string } }, { root: posixRoot, config });
  assert.equal(rule(edit('// @ts-ignore\na();\n// @ts-ignore\nb();', '// @ts-ignore\na();\nb();')), 'suppression:ts-ignore');
});
