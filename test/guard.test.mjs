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

function bash(command, root = posixRoot, cwd = root) {
  return evaluate({ tool_name: 'Bash', tool_input: { command }, cwd }, { root, config });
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
    'git clean --forc': 'git-clean-force',
    'git clean --for': 'git-clean-force',
    'git clean --fo': 'git-clean-force',
    'git clean --f': 'git-clean-force',
    'git clean -d --forc': 'git-clean-force',
    'git clean --dry-run --forc': 'git-clean-force',
    'git -C /work/app clean --f': 'git-clean-force',
    'git checkout --forc HEAD': 'git-checkout-all',
    'git checkout --for HEAD': 'git-checkout-all',
    'git checkout --fo HEAD': 'git-checkout-all',
    'git checkout --f HEAD': 'git-checkout-all',
    'git checkout --forc': 'git-checkout-all',
    "git restore '*?'": 'git-restore-all',
    "git checkout '*?'": 'git-checkout-all',
    "git restore '**/*'": 'git-restore-all',
    "git checkout '**/*'": 'git-checkout-all',
    "git checkout ':(glob)**/*'": 'git-checkout-all',
    "git restore ':(top,glob)**/*'": 'git-restore-all',
    "git checkout -f -- '**/*'": 'git-checkout-all',
    "git restore '*/*'": 'git-restore-all',
    "git restore 'src/../**/*'": 'git-restore-all',
    'git branch -D feature': 'git-branch-delete',
    'git checkout .': 'git-checkout-all',
    'git checkout ./': 'git-checkout-all',
    'git checkout ././': 'git-checkout-all',
    'git checkout .//': 'git-checkout-all',
    'git checkout -- .': 'git-checkout-all',
    'git checkout -- ./': 'git-checkout-all',
    'git checkout -f .': 'git-checkout-all',
    'git checkout HEAD -- .': 'git-checkout-all',
    'git -C . checkout .': 'git-checkout-all',
    'git -C /work/app reset --hard HEAD': 'git-reset-hard',
    'git --no-pager reset --hard': 'git-reset-hard',
    'git -C . clean -fd': 'git-clean-force',
    'git -C . branch -D feature': 'git-branch-delete',
    'git -C "/work/my app" push': 'git-push',
    'git restore .': 'git-restore-all',
    'git restore ./': 'git-restore-all',
    'git restore ././': 'git-restore-all',
    'git -C . restore ./': 'git-restore-all',
    'git checkout "."': 'git-checkout-all',
    "git checkout '.'": 'git-checkout-all',
    'git checkout "./"': 'git-checkout-all',
    'git checkout -- "."': 'git-checkout-all',
    'git checkout HEAD -- "."': 'git-checkout-all',
    'git -C . checkout "."': 'git-checkout-all',
    'git restore "."': 'git-restore-all',
    'git restore --source=HEAD "."': 'git-restore-all',
    'git restore "*"': 'git-restore-all',
    'git checkout -- "*"': 'git-checkout-all',
    'git restore :/': 'git-restore-all',
    'git checkout :/': 'git-checkout-all',
    'git restore ":(top)"': 'git-restore-all',
    'git restore ":(top)*"': 'git-restore-all',
    "git restore ':/*'": 'git-restore-all',
    'git checkout ":/**"': 'git-checkout-all',
    'git restore ":(top,glob)**"': 'git-restore-all',
    'git restore "::*"': 'git-restore-all',
    'git restore "./*"': 'git-restore-all',
    'git restore -- src/../.': 'git-restore-all',
    'git checkout -f': 'git-checkout-all',
    'git checkout -f --': 'git-checkout-all',
    'git checkout -f -- ..': 'git-checkout-all',
    'git checkout -f ./..': 'git-checkout-all',
    'git checkout -f HEAD': 'git-checkout-all',
    'git checkout -f main': 'git-checkout-all',
    'git checkout -f v1.2.3': 'git-checkout-all',
    'git checkout -f origin/main': 'git-checkout-all',
    'git checkout -f release/v1.2': 'git-checkout-all',
    'git checkout -f src/a.ts': 'git-checkout-all',
    'git checkout -fb feature': 'git-checkout-all',
    'git checkout -b feature -f': 'git-checkout-all',
    'git switch -f main': 'git-switch-discard',
    'git switch --discard-changes main': 'git-switch-discard',
    'FOO=1 git checkout -f main': 'git-checkout-all',
    'env git checkout -f main': 'git-checkout-all',
    'FOO=1 BAR=2 env -iu BAZ git switch -f main': 'git-switch-discard',
    'env -S "git checkout -f main"': 'git-checkout-all',
    'FOO=1 rm -rf src': 'recursive-delete',
    'git reset --h': 'git-reset-hard',
    'git reset --ha': 'git-reset-hard',
    'git reset --har': 'git-reset-hard',
    'git reset \\\n  --hard': 'git-reset-hard',
    'git checkout \\\n  .': 'git-checkout-all',
    'git clean \\\n  -fd': 'git-clean-force',
    'git branch \\\n  -D feature': 'git-branch-delete',
    'Write-Output foo\\\ngit push origin main': 'git-push',
    'Write-Output \\\ngit checkout -f main': 'git-checkout-all',
    'sudo -n rm -rf src': 'recursive-delete',
    'sudo -u root rm -rf src': 'recursive-delete',
    'sudo -nu root rm -rf src': 'recursive-delete',
    'sudo -nuroot rm -rf src': 'recursive-delete',
    'sudo -Eg wheel git checkout -f main': 'git-checkout-all',
    'sudo -n FOO=1 rm -rf src': 'recursive-delete',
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
    'git checkout -bfeature',
    'git checkout -Bfix/login',
    'git checkout -qbfix',
    'git checkout ./src',
    'git checkout ././src',
    'git checkout ..',
    'git checkout -f -- src/a.ts',
    'git checkout -f HEAD -- README',
    'git checkout HEAD -- src/a.ts',
    'git -C . status',
    'git -C . checkout -b feature',
    'git -C . restore src/a.ts',
    'git restore src/a.ts',
    "git restore 'src/*'",
    "git restore 'src/**/*'",
    "git restore '*.ts'",
    "git diff -- '**/*'",
    'git restore ./src',
    'git restore ":(top)src/a.ts"',
    'git reset --soft HEAD',
    'git reset --mixed',
    'git reset --help',
    'git reset --he',
    'git switch main',
    'git switch -c feature',
    'git switch -cfeature',
    'git switch -Cfix/login',
    'git switch --detach main',
    'FOO=1 env -u BAR git checkout -bfeature',
    'git checkout "./src"',
    'git checkout "src/a.ts"',
    'git checkout :/src',
    'git checkout ".."',
    'git restore ./src/../tracked.txt',
    'git checkout -f ./src/a.ts',
    'git checkout --forc -- src/a.ts',
    'git checkout --forc ./src/a.ts',
    'git checkout --forc HEAD -- src/a.ts',
    'git checkout --f -- src/a.ts',
    'git checkout --no-force HEAD',
    'git checkout -f \\\n  ./src/a.ts',
    'git checkout -f HEAD -- src/a.ts',
    'git commit -m "checkout ."',
    'git commit -m "reset --hard"',
    'sudo -n rm -rf node_modules',
    'sudo -nu root rm -rf node_modules',
    'rm -rf \\\n  node_modules',
    'npm test',
    'cat README.md',
    'cat .env.example',
    'prisma migrate dev --create-only',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('blocks printing env and key files', () => {
  for (const command of [
    'cat .env',
    'cat config/.env.local',
    'type .env',
    'Get-Content .env.production',
    'head -n 5 server.pem',
    'sudo cat .env',
    'sudo -n head .env',
    'sudo -nu root cat .env',
    'env -i cat .env',
  ]) {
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
  assert.equal(rule(bash('rm -rf dist/*/../../src')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf node_modules/*/../../src')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf /tmp/foo*/../../etc')), 'recursive-delete');
  assert.equal(bash('rm -rf dist/*/../src'), null, 'glob that stays inside dist');
  assert.equal(rule(bash('rm -rf ~/projects')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf $HOME')), 'recursive-delete');
  assert.equal(rule(bash('cd /tmp && rm -fr /work/app/src')), 'recursive-delete');
  assert.equal(bash('rm -r src/file.txt'), null, 'not forced, and not a directory');
  assert.equal(rule(bash('rm --recursive --forc src')), 'recursive-delete');
  assert.equal(rule(bash('rm --r --f src')), 'recursive-delete');
  assert.equal(rule(bash('rm -r --forc src')), 'recursive-delete');
  assert.equal(rule(bash('rm --recur -f src')), 'recursive-delete');
  assert.equal(rule(bash('rm --fo --recursive src')), 'recursive-delete');
  assert.equal(bash('rm --r --f node_modules'), null);
  assert.equal(bash('rm --recursive --forc dist/*'), null);
  assert.equal(rule(bash('git rm -rf .')), 'recursive-delete');
  assert.equal(rule(bash('git rm -fr src')), 'recursive-delete');
  assert.equal(rule(bash('git rm -r -f src')), 'recursive-delete');
  assert.equal(rule(bash('git rm -f -r .')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf :/')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf "*"')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf src/../.')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf node_modules/../src')), 'recursive-delete');
  assert.equal(rule(bash('git -C . rm -rf src')), 'recursive-delete');
  assert.equal(rule(bash('git -C "/work/my app" rm -rf src')), 'recursive-delete');
  assert.equal(rule(bash('git --no-pager rm --recursive -f src')), 'recursive-delete');
  assert.equal(rule(bash('git rm --forc -r .')), 'recursive-delete');
  assert.equal(rule(bash('git rm --for -r src')), 'recursive-delete');
  assert.equal(rule(bash('git rm --fo -r src')), 'recursive-delete');
  assert.equal(rule(bash('git rm --f -r .')), 'recursive-delete');
  assert.equal(rule(bash('git rm -n --forc --no-dry-run -r src')), 'recursive-delete');
  assert.equal(bash('git rm --forc -r node_modules'), null);
  assert.equal(bash('git rm --forc -n -r src'), null, 'dry-run removes nothing');
  assert.equal(rule(bash('git rm -n --no-d -rf .')), 'recursive-delete');
  assert.equal(rule(bash('git rm -n --no-dry -rf .')), 'recursive-delete');
  assert.equal(rule(bash('git rm -n --no-dry-r -rf src')), 'recursive-delete');
  assert.equal(rule(bash('git rm --dry-run --no-d -rf .')), 'recursive-delete');
  assert.equal(bash('git rm --d -rf src'), null, '--d is --dry-run');
  assert.equal(bash('git rm -n --no-d --dry-run -rf .'), null, 'a later --dry-run wins');
  assert.equal(bash('git rm --no-dry-run -n -rf src'), null, 'a later -n wins');
  assert.equal(bash('git rm -n --no-quiet -rf src'), null, '--no-quiet does not cancel the dry run');
  assert.equal(bash('git rm -n --no-d -rf node_modules'), null);
  assert.equal(bash('git rm --forc src/a.ts'), null, 'one file, same as git rm -f');
  assert.equal(bash('git rm -rf node_modules'), null);
  assert.equal(bash('git rm -rf dist/*'), null);
  assert.equal(bash('git rm -r src'), null, 'git refuses a dirty tree without -f');
  assert.equal(bash('git rm -f src/a.ts'), null, 'one file, same as git checkout -f');
  assert.equal(bash('git rm -rf --dry-run src'), null);
  assert.equal(bash('git rm -n -rf src'), null);
  assert.equal(bash('git commit -m "git rm -rf src"'), null);
});

test('a project inside the OS temp dir is not disposable', () => {
  const root = path.join(os.tmpdir(), 'app');
  assert.equal(rule(bash('rm -rf src', root)), 'recursive-delete');
  assert.equal(rule(bash('rm -rf .', root)), 'recursive-delete');
  assert.equal(rule(bash(`rm -rf ${root}`, root)), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf src', root)), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf .', root)), 'recursive-delete');
  assert.equal(bash('rm -rf node_modules', root), null);
  assert.equal(bash(`rm -rf ${path.join(os.tmpdir(), 'scratch')}`, root), null);
});

test('git submodule -f discards uncommitted submodule work', () => {
  for (const command of [
    'git submodule update -f',
    'git submodule update --init -f',
    'git submodule --quiet update -f --recursive',
    'git submodule deinit -f --all',
    'git submodule deinit -f child',
    'git -C . submodule update -f',
  ]) {
    assert.equal(rule(bash(command)), 'git-submodule-force', command);
  }
  for (const command of [
    'git submodule update --init',
    'git submodule deinit --all',
    'git submodule status',
    'git submodule add -f ./child child',
    'git commit -m "git submodule update -f"',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('git rm respects --, option arguments, pathspec magic, and effective -C/--work-tree cwd', () => {
  assert.equal(rule(bash('git rm -rf -- src -notes')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf -- src --dry-run')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf -n --no-dry-run src')), 'recursive-delete');
  assert.equal(rule(bash('rm -rf -- dist -notes')), 'recursive-delete');
  assert.equal(bash('git rm -- -rf src'), null);
  assert.equal(bash('git rm -rf -- dist/-notes'), null);

  assert.equal(rule(bash('git rm -rf --pathspec-from-file dist/paths')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf --pathspec-from-file=dist/paths')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf --pathspec-from-file dist/paths dist')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf --pathspec-from-file -')), 'recursive-delete');
  assert.equal(bash('git rm -rf --pathspec-from-file dist/paths --no-pathspec-from-file dist'), null);

  assert.equal(rule(bash('git -C .. rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('git -C.. rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('git -C dist -C .. rm -rf src')), 'recursive-delete');
  assert.equal(rule(bash('git -C -dash rm -rf ../../src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(bash('git -C -dash rm -rf ../sub', posixRoot, '/work/app/dist'), null);
  assert.equal(rule(bash('git -C $DIR rm -rf dist')), 'recursive-delete');
  assert.equal(rule(bash('git --git-dir=/work/app/.git --work-tree=/work/app rm -rf src', posixRoot, os.tmpdir())), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf :/src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('git rm -rf ":(top)src"', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(bash('git -C .. rm -rf dist', posixRoot, '/work/app/dist'), null);
  assert.equal(bash('git -C dist rm -rf sub'), null);
});

test('prefixed commands, shell -c wrappers, and git submodule foreach cannot bypass guard', () => {
  const blocked = {
    'sudo git rm -rf src': 'recursive-delete',
    'sudo -u root -E git rm -rf src': 'recursive-delete',
    'sudo git submodule update -f': 'git-submodule-force',
    'env git rm -rf src': 'recursive-delete',
    'env -i GIT_TRACE=1 git rm -rf src': 'recursive-delete',
    'env -S "git rm -rf src"': 'recursive-delete',
    'GIT_PAGER=cat git rm -rf src': 'recursive-delete',
    'nohup git rm -rf src': 'recursive-delete',
    'command git rm -rf src': 'recursive-delete',
    'timeout 10 nice -n 5 /usr/bin/git rm -rf src': 'recursive-delete',
    'sudo cat .env': 'print-env',
    'sh -c "git rm -rf src"': 'recursive-delete',
    'bash -lc "git checkout -f ."': 'git-checkout-all',
    'bash -o pipefail -c -- "git rm -rf src"': 'recursive-delete',
    'sh -c "sh -c \\"git rm -rf src\\""': 'recursive-delete',
    'pwsh -NoProfile -Command "Remove-Item -Recurse -Force src"': 'recursive-delete',
    'cmd /c "git rm -rf src"': 'recursive-delete',
    'eval "git rm -rf src"': 'recursive-delete',
    "git submodule foreach 'git checkout -f .'": 'git-checkout-all',
    'git submodule foreach "git restore ."': 'git-restore-all',
    "git submodule --quiet foreach --recursive 'git rm -rf src'": 'recursive-delete',
    "git submodule foreach -- 'rm -rf .'": 'recursive-delete',
    'git submodule foreach git checkout -f .': 'git-checkout-all',
    'sudo sh -c "git submodule foreach \'git checkout -f .\'"': 'git-checkout-all',
    "bash -c $'rm -rf src'": 'recursive-delete',
    "bash -c $'git checkout -f HEAD'": 'git-checkout-all',
    "bash -c $'rm -rf\\x20src'": 'recursive-delete',
    "bash -c $'$(rm -rf src)'": 'recursive-delete',
    "sh -c $'rm -rf src'": 'recursive-delete',
    "sudo bash -c $'rm -rf src'": 'recursive-delete',
    "$'rm' -rf src": 'recursive-delete',
    '$(rm -rf src)': 'recursive-delete',
    '$(git clean --forc)': 'git-clean-force',
    '$(git checkout --forc HEAD)': 'git-checkout-all',
    '`rm -rf src`': 'recursive-delete',
    'cat <(rm -rf src)': 'recursive-delete',
    '<(rm -rf src)': 'recursive-delete',
    'echo "$(rm -rf src)"': 'recursive-delete',
    'echo "`rm -rf src`"': 'recursive-delete',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  assert.equal(rule(bash('sudo -D .. git rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('env -C .. git rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash("git submodule foreach 'rm -rf .'", posixRoot, '/work/app/dist')), 'recursive-delete');

  for (const command of [
    'command -v git',
    "echo $'hello'",
    "echo '$(rm -rf src)'",
    'echo "\\$(rm -rf src)"',
    'sudo git status',
    'sh -c "git rm -rf dist"',
    'git submodule update -- -force',
    "git submodule foreach 'git status'",
    "git submodule foreach --recursive 'rm -rf dist'",
    'git commit -m "git submodule foreach \'git checkout -f .\'"',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('unquoted backslash escapes are the command bash runs', () => {
  const blocked = {
    'gi\\t checkout .': 'git-checkout-all',
    'git chec\\kout .': 'git-checkout-all',
    'git \\-C . chec\\kout .': 'git-checkout-all',
    'git -C . chec\\kout .': 'git-checkout-all',
    'git checkout --for\\ce HEAD': 'force',
    'git clean \\-fd': 'git-clean-force',
    'git reset --har\\d': 'git-reset-hard',
    'git switch --discard-change\\s main': 'git-switch-discard',
    'git branch -\\D feature': 'git-branch-delete',
    'git submodule u\\pdate -f': 'git-submodule-force',
    'git submodule for\\each "rm -rf src"': 'recursive-delete',
    'r\\m -rf src': 'recursive-delete',
    '/bin/r\\m -rf src': 'recursive-delete',
    'sudo r\\m -rf src': 'recursive-delete',
    'command r\\m -rf src': 'recursive-delete',
    'bas\\h -c "rm -rf src"': 'recursive-delete',
    'bash \\-c "r\\m -rf src"': 'recursive-delete',
    'sudo bash \\-c "r\\m -rf src"': 'recursive-delete',
    'gi\\t push origin main': 'git-push',
    'np\\m publish': 'publish',
    'c\\at .env': 'print-env',
    'c\\at .en\\v': 'print-env',
    'he\\ad -n 5 server.pem': 'print-env',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'rm -rf dist\\sub',
    'rm -rf packages\\web\\.next',
    'r\\m -rf node_modules',
    'r\\m -rf dist\\sub',
    'git -C dist\\sub status',
    'git\\ checkout .',
  ]) {
    assert.equal(bash(command), null, command);
  }
  assert.equal(bash('Remove-Item -Path C:\\work\\app\\dist -Recurse -Force', winRoot), null);
  assert.equal(rule(bash('Remove-Item -Path C:\\work\\app\\src -Recurse -Force', winRoot)), 'recursive-delete');
});

test('PowerShell Remove-Item and Windows paths', () => {
  assert.equal(bash('Remove-Item -Recurse -Force node_modules', winRoot), null);
  assert.equal(bash('Remove-Item -Path C:\\work\\app\\dist -Recurse -Force', winRoot), null);
  assert.equal(rule(bash('Remove-Item -Recurse -Force src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -r -Force src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -R -Force C:\\work\\app\\src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -Recurse:$true -Force:$true src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -Recurse:$flag -Force src', winRoot)), 'recursive-delete');
  assert.equal(bash('Remove-Item -Recurse:$false -Force src/a.txt', winRoot), null);
  assert.equal(bash('Remove-Item -Recurse -Force:$false src/a.txt', winRoot), null);
  assert.equal(bash('Remove-Item -r:0 -fo src/a.txt', winRoot), null);
  assert.equal(bash('rm -Recurse:$false -Force src/a.txt', winRoot), null);
  assert.equal(rule(bash('Write-Output \\\nRemove-Item -Recurse -Force src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Set-Location C:\\\r\nRemove-Item -r -Force src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('Remove-Item -Recurse -Force .\\\n/node_modules', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('ri -r -fo src', winRoot)), 'recursive-delete');
  assert.equal(rule(bash('del -r -Force src', winRoot)), 'recursive-delete');
  assert.equal(bash('Remove-Item -r -Force node_modules', winRoot), null);
  assert.equal(bash('Remove-Item -r -Force C:\\work\\app\\dist', winRoot), null);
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
    '/* eslint-disable no-console */ const x = "-- fake";': 'suppression:eslint-disable',
    '/* eslint-disable no-console -- */': 'suppression:eslint-disable',
    '// oxlint-disable-next-line no-console': 'suppression:oxlint-disable',
    '/* oxlint-disable no-console */ const x = "-- fake";': 'suppression:oxlint-disable',
    '/* oxlint-disable no-console -- */': 'suppression:oxlint-disable',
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
    '/* eslint-disable no-console -- CLI output */',
    '// oxlint-disable-next-line no-console -- CLI output',
    '/* oxlint-disable no-console -- CLI output */',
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

test('non-interactive rm -r deletes a real source directory without --force', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-rm-'));
  try {
    fs.mkdirSync(path.join(root, 'src'));
    fs.writeFileSync(path.join(root, 'src', 'a.ts'), 'unstaged');
    fs.writeFileSync(path.join(root, 'file.txt'), 'one');
    fs.mkdirSync(path.join(root, 'node_modules'));
    for (const command of ['rm -r src', 'rm -R src', 'rm --recursive src', 'rm --r src', 'rm --recursive --verbose src', 'sudo rm -r src']) {
      assert.equal(rule(bash(command, root)), 'recursive-delete', command);
    }
    assert.equal(bash('rm -r file.txt', root), null);
    assert.equal(bash('rm -r node_modules', root), null);
    assert.equal(bash('rm --recursive node_modules', root), null);
    assert.equal(bash('rm --r node_modules', root), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('parent paths, pathspec files, and one-shot aliases cannot discard the work tree', () => {
  const blocked = {
    'git -C src checkout ..': 'git-checkout-all',
    'git -C src restore ..': 'git-restore-all',
    'git -C src checkout -- ..': 'git-checkout-all',
    'git -C src restore ".."': 'git-restore-all',
    'git -C sub/nested restore ../..': 'git-restore-all',
    'git -C sub/nested checkout -- ../..': 'git-checkout-all',
    'cd src && git restore ..': 'git-restore-all',
    'cd src && git checkout ..': 'git-checkout-all',
    'cd sub/nested && git checkout -- ../..': 'git-checkout-all',
    'builtin cd src && git restore ..': 'git-restore-all',
    'pushd src && git checkout ..': 'git-checkout-all',
    'Set-Location src; git restore ..': 'git-restore-all',
    'printf . | git checkout --pathspec-from-file=-': 'git-checkout-all',
    'git restore --pathspec-from-file=-': 'git-restore-all',
    'git checkout --pathspec-from-file=list.txt': 'git-checkout-all',
    'git checkout --pathspec-from-fil=list.txt': 'git-checkout-all',
    'git restore --pathspec-from=list.txt': 'git-restore-all',
    'git -c alias.x="checkout ." x': 'git-checkout-all',
    'git -c alias.x="restore ." x': 'git-restore-all',
    'git -c alias.x="reset --hard" x': 'git-reset-hard',
    'git -c alias.x="clean -fd" x': 'git-clean-force',
    'git -c alias.x="!rm -rf src" x': 'recursive-delete',
    'git -c alias.x="!git checkout ." x': 'git-checkout-all',
    'git -c alias.boom="!rm -rf" boom src': 'recursive-delete',
    'git -c alias.a=b -c alias.b="checkout ." a': 'git-checkout-all',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'git checkout ..',
    'git -C src checkout ../..',
    'git -C sub/nested restore ..',
    'cd src && git restore ./a.ts',
    'cd sub/nested && git restore ..',
    'cd src && rm -rf ../node_modules',
    'git checkout --pathspec-from-file=list.txt --no-pathspec-from-file -- src/a.ts',
    'git -c alias.st=status st',
    'git -c alias.co=checkout co -- src/a.ts',
    'git -c color.ui=false status',
    'git -c alias.checkout="status" checkout -- src/a.ts',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('shell syntax cannot hide a command that deletes or discards work', () => {
  const blocked = {
    '(rm -rf src)': 'recursive-delete',
    '{ rm -rf src; }': 'recursive-delete',
    '! rm -rf src': 'recursive-delete',
    'if true; then rm -rf src; fi': 'recursive-delete',
    'while true; do rm -rf src; break; done': 'recursive-delete',
    'for f in src; do rm -rf src; done': 'recursive-delete',
    'until false; do rm -rf src; break; done': 'recursive-delete',
    '</dev/null rm -rf src': 'recursive-delete',
    '< /dev/null rm -rf src': 'recursive-delete',
    '2>/dev/null rm -rf src': 'recursive-delete',
    'rm</dev/null -rf src': 'recursive-delete',
    'rm -rf</dev/null src': 'recursive-delete',
    '&>/dev/null rm -rf src': 'recursive-delete',
    'coproc rm -rf src': 'recursive-delete',
    'coproc FOO { rm -rf src; }': 'recursive-delete',
    'f() { rm -rf src; }; f': 'recursive-delete',
    'function f { rm -rf src; }; f': 'recursive-delete',
    '{rm,-rf,src}': 'recursive-delete',
    '2>&1 rm -rf src': 'recursive-delete',
    '< /dev/null git checkout --forc HEAD': 'git-checkout-all',
    '(git checkout --forc HEAD)': 'git-checkout-all',
    '! git checkout --forc HEAD': 'git-checkout-all',
    'if true; then git clean --forc; fi': 'git-clean-force',
    '{ git checkout --forc HEAD; }': 'git-checkout-all',
    'FOO=1 < /dev/null rm -rf src': 'recursive-delete',
    '< /dev/null FOO=1 rm -rf src': 'recursive-delete',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    '(rm -rf node_modules)',
    '{ rm -rf node_modules; }',
    '! rm -rf dist',
    'if true; then rm -rf dist; fi',
    '</dev/null rm -rf node_modules',
    '< /dev/null echo hello',
    'if true; then echo ok; fi',
    '{ echo ok; }',
    '{rm,-rf,node_modules}',
    "echo '{rm,-rf,src}'",
    'rm -rf node_modules 2>/dev/null',
    'rm</dev/null -rf node_modules',
    'rm -rf {node_modules,dist}',
    'echo {a,b}',
    'echo hello > /tmp/out',
    'git commit -m "(rm -rf src)"',
    'git commit -m "{ rm -rf src; }"',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('trap actions and shell here-strings are checked as commands', () => {
  const blocked = {
    "trap 'rm -rf src' EXIT": 'recursive-delete',
    'trap "rm -rf src" EXIT': 'recursive-delete',
    "trap -- 'rm -rf src' EXIT": 'recursive-delete',
    "trap 'rm -rf src' 0": 'recursive-delete',
    "trap 'rm -rf src' DEBUG": 'recursive-delete',
    "trap 'git checkout .' EXIT": 'git-checkout-all',
    "trap 'git reset --hard' ERR": 'git-reset-hard',
    "builtin trap 'rm -rf src' EXIT": 'recursive-delete',
    "builtin -- trap 'rm -rf src' EXIT": 'recursive-delete',
    "command trap 'rm -rf src' EXIT": 'recursive-delete',
    "sudo trap 'rm -rf src' EXIT": 'recursive-delete',
    "bash <<< 'rm -rf src'": 'recursive-delete',
    "bash<<<'rm -rf src'": 'recursive-delete',
    "bash -- <<< 'rm -rf src'": 'recursive-delete',
    "bash - <<< 'rm -rf src'": 'recursive-delete',
    "bash -s <<< 'rm -rf src'": 'recursive-delete',
    "bash -s /etc/hostname <<< 'rm -rf src'": 'recursive-delete',
    "sh <<< 'rm -rf src'": 'recursive-delete',
    "dash <<< 'git clean -fd'": 'git-clean-force',
    "bash <<< 'true' <<< 'rm -rf src'": 'recursive-delete',
    "bash <<< 'true' -c 'rm -rf src'": 'recursive-delete',
    "sudo bash <<< 'rm -rf src'": 'recursive-delete',
    "env bash <<< 'rm -rf src'": 'recursive-delete',
    "echo \"$(bash <<< 'rm -rf src')\"": 'recursive-delete',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'trap -l',
    'trap -p',
    'trap -p EXIT',
    'trap EXIT',
    'trap - EXIT',
    "trap '' EXIT",
    "trap 'echo hi' EXIT",
    "trap 'rm -rf node_modules' EXIT",
    'trap -- - EXIT',
    "bash <<< 'echo hi'",
    "bash <<< 'npm test'",
    "bash <<< 'rm -rf node_modules'",
    "bash <<< 'rm -rf src' <<< 'true'",
    "bash -c 'echo hi' <<< 'rm -rf src'",
    "bash <<< 'rm -rf src' -c 'true'",
    "echo <<< 'rm -rf src'",
    "cat <<< 'rm -rf src'",
    "bash ./run.sh <<< 'rm -rf src'",
    "bash <<< 'rm -rf src' ./run.sh",
    "bash - ./run.sh <<< 'rm -rf src'",
    'builtin echo hi',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('git checkout-index -af overwrites uncommitted work', () => {
  const blocked = {
    'git checkout-index -af': 'git-checkout-all',
    'git checkout-index -fa': 'git-checkout-all',
    'git checkout-index -a -f': 'git-checkout-all',
    'git checkout-index -auf': 'git-checkout-all',
    'git checkout-index -anf': 'git-checkout-all',
    'git checkout-index "-af"': 'git-checkout-all',
    'git checkout-index --all -f': 'git-checkout-all',
    'git checkout-index --all --forc': 'git-checkout-all',
    'git checkout-index --all --for': 'git-checkout-all',
    'git checkout-index --all --fo': 'git-checkout-all',
    'git checkout-index --all --f': 'git-checkout-all',
    'git checkout-index --a -f': 'git-checkout-all',
    'git checkout-index --al --quiet -f': 'git-checkout-all',
    'git checkout-index -af --prefix=./': 'git-checkout-all',
    'git checkout-index -af --prefix=src/../': 'git-checkout-all',
    'git checkout-index -af --prefix=': 'git-checkout-all',
    'git checkout-index -af --prefix=.': 'git-checkout-all',
    'git checkout-index --prefix=/tmp/out/ -af --no-prefix': 'git-checkout-all',
    'git checkout-index --prefix=/work/app/ -af': 'git-checkout-all',
    'git checkout-index --temp -af --no-temp': 'git-checkout-all',
    'git checkout-index -f --stdin': 'git-checkout-all',
    'git ls-files | git checkout-index -f --stdin': 'git-checkout-all',
    'git ls-files -z | git checkout-index -f -z --stdin': 'git-checkout-all',
    'printf "src/a.ts\\n" | git checkout-index --stdin --forc': 'git-checkout-all',
    'cd src && git checkout-index -af': 'git-checkout-all',
    'git -C src checkout-index -af': 'git-checkout-all',
    'sudo git checkout-index -af': 'git-checkout-all',
    'git checkout-index --all --force': 'force',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  assert.equal(rule(bash('git checkout-index -af', winRoot)), 'git-checkout-all');

  for (const command of [
    'git checkout-index -a',
    'git checkout-index --all',
    'git checkout-index -f -- src/a.ts',
    'git checkout-index -af -- src/a.ts',
    'git checkout-index -f --stdin -- src/a.ts',
    'git checkout-index -af --stdin',
    'git checkout-index --all --s',
    'git checkout-index -af --prefix',
    'git checkout-index -a -f --no-force',
    'git checkout-index -af --no-f',
    'git checkout-index -af --no-all',
    'git checkout-index -af --no-a',
    'git checkout-index --stdin --no-stdin -f',
    'git checkout-index --temp -af',
    'git checkout-index --all --temp -f',
    'git checkout-index -af --prefix=/tmp/out/',
    'git checkout-index -af --prefix=/tmp/out',
    'git checkout-index --all --p /tmp/out/ -f',
    'git ls-files | git checkout-index -f --stdin --prefix=/tmp/out/',
    'git commit -m "checkout-index -af"',
  ]) {
    assert.equal(bash(command), null, command);
  }
  assert.equal(bash('git checkout-index -af --prefix=C:/temp/', winRoot), null);
  assert.equal(rule(bash('git checkout-index -af --prefix=C:/work/app/', winRoot)), 'git-checkout-all');
});

test('dynamic path lists and xargs cannot discard uncommitted work', () => {
  const blocked = {
    'git checkout -- $(git diff --name-only)': 'git-checkout-all',
    'git restore $(git diff --name-only)': 'git-restore-all',
    'git checkout HEAD -- $(git ls-files -m)': 'git-checkout-all',
    'git restore --source=HEAD --worktree -- $(git ls-files)': 'git-restore-all',
    'git checkout $(echo .)': 'git-checkout-all',
    'git checkout -- "$(echo .)"': 'git-checkout-all',
    'git checkout -- `git diff --name-only`': 'git-checkout-all',
    "bash -c 'git checkout -- $(git diff --name-only)'": 'git-checkout-all',
    'git diff --name-only | xargs git checkout --': 'git-checkout-all',
    'git ls-files -m | xargs git restore': 'git-restore-all',
    "git diff --name-only | xargs -d '\\n' git checkout --": 'git-checkout-all',
    'echo --hard | xargs git reset': 'git-reset-hard',
    'echo -fd | xargs git clean': 'git-clean-force',
    "printf '%s\\n' -f main | xargs git switch": 'git-switch-discard',
    "printf '%s\\n' -rf src | xargs rm": 'recursive-delete',
    'echo src | xargs rm -rf': 'recursive-delete',
    'xargs rm -rf src': 'recursive-delete',
    'echo src | xargs -I {} rm -rf {}': 'recursive-delete',
    'echo -rf . | xargs git rm': 'recursive-delete',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'git checkout -b release-$(date +%F)',
    "git checkout -- '$(echo .)'",
    'git checkout -- src/a.ts',
    'echo node_modules | xargs rm -rf',
    'xargs rm -rf node_modules',
    'echo --soft HEAD | xargs git reset',
    'echo src/a.ts | xargs git checkout --',
    'xargs git status',
    'echo status | xargs git',
    'xargs echo hello',
    'git diff --name-only | xargs git add',
    'echo --hard || xargs git reset',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('shells that execute producer output cannot hide deletes or discards', () => {
  const blocked = {
    '$(echo rm -rf src)': 'recursive-delete',
    '$(echo rm) -rf src': 'recursive-delete',
    '/usr/bin/$(echo rm) -rf src': 'recursive-delete',
    'sudo $(echo rm -rf src)': 'recursive-delete',
    '`echo rm -rf src`': 'recursive-delete',
    '$(printf "%s" "rm -rf src")': 'recursive-delete',
    'eval "$(echo rm -rf src)"': 'recursive-delete',
    'bash -c "$(echo rm -rf src)"': 'recursive-delete',
    'bash <(echo "rm -rf src")': 'recursive-delete',
    'sh <(printf "%s\\n" "rm -rf src")': 'recursive-delete',
    '. <(echo "rm -rf src")': 'recursive-delete',
    'source <(echo "rm -rf src")': 'recursive-delete',
    'echo "rm -rf src" | bash': 'recursive-delete',
    'printf "%s\\n" "rm -rf src" | sh': 'recursive-delete',
    'echo "rm -rf src" | bash -s': 'recursive-delete',
    'echo "rm -rf src" | sudo -n bash': 'recursive-delete',
    'echo "git checkout -- ." | bash': 'git-checkout-all',
    '$(echo git checkout -- .)': 'git-checkout-all',
    'bash <(echo "git checkout -- .")': 'git-checkout-all',
    '$(which rm) -rf src': 'shell-output',
    'cat script.sh | bash': 'shell-output',
    'bash <(cat script.sh)': 'shell-output',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'echo $(date)',
    'echo $(echo rm -rf src)',
    'git checkout -b release-$(date +%F)',
    '$(echo git status)',
    '$(echo rm -rf node_modules)',
    'echo "rm -rf node_modules" | bash',
    'echo "git status" | bash',
    'echo "rm -rf src" | bash -c "cat"',
    'echo "rm -rf src" | bash script.sh',
    'echo hi || bash',
    'bash script.sh',
    'cat README.md',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('shell cd is applied before later relative deletes', () => {
  assert.equal(rule(bash('cd .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('cd ../.. && rm -rf src', posixRoot, '/work/app/node_modules/pkg')), 'recursive-delete');
  assert.equal(rule(bash('cd /work/app && rm -rf src', posixRoot, '/tmp/agent')), 'recursive-delete');
  assert.equal(rule(bash('cd /work/app && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('false || cd .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('cd dist || rm -rf src')), 'recursive-delete');
  assert.equal(bash('cd dist || rm -rf src', posixRoot, '/work/app/dist'), null);
  assert.equal(rule(bash('builtin cd .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('command cd .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('cd -- .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('pushd .. && rm -rf src', posixRoot, '/work/app/dist')), 'recursive-delete');
  assert.equal(rule(bash('Set-Location ..; Remove-Item -Recurse -Force src', winRoot, 'C:\\work\\app\\dist')), 'recursive-delete');
  assert.equal(bash('cd /tmp && rm -rf scratch'), null);
  assert.equal(bash('cd dist && rm -rf ../node_modules'), null);
  assert.equal(bash('cd dist && rm -rf src', posixRoot, '/work/app/dist'), null);
  assert.equal(rule(bash('cd $DIR && rm -rf src')), 'recursive-delete');
  assert.equal(rule(bash('cd && rm -rf src')), 'recursive-delete');
});

test('util-linux wrappers cannot hide deletes, discards, or secret prints', () => {
  const blocked = {
    'flock . rm -rf src': 'recursive-delete',
    'flock -x . rm -rf src': 'recursive-delete',
    'flock -w 1 . rm -rf src': 'recursive-delete',
    'flock . -c "rm -rf src"': 'recursive-delete',
    'flock -x . -c "rm -rf src"': 'recursive-delete',
    'flock . --command "rm -rf src"': 'recursive-delete',
    'ionice rm -rf src': 'recursive-delete',
    'ionice -c2 -n0 rm -rf src': 'recursive-delete',
    'ionice -c 2 rm -rf src': 'recursive-delete',
    'ionice -t rm -rf src': 'recursive-delete',
    'ionice --class 2 --classdata 0 rm -rf src': 'recursive-delete',
    'chrt -b 0 rm -rf src': 'recursive-delete',
    'chrt --batch 0 rm -rf src': 'recursive-delete',
    'chrt -o 0 rm -rf src': 'recursive-delete',
    'taskset -c 0 rm -rf src': 'recursive-delete',
    'taskset 0x1 rm -rf src': 'recursive-delete',
    'prlimit rm -rf src': 'recursive-delete',
    'prlimit --nofile=1024 rm -rf src': 'recursive-delete',
    'prlimit -n1024 rm -rf src': 'recursive-delete',
    'prlimit --core=0 rm -rf src': 'recursive-delete',
    'setpriv --inh-caps=-all rm -rf src': 'recursive-delete',
    'setpriv --no-new-privs rm -rf src': 'recursive-delete',
    'setarch x86_64 rm -rf src': 'recursive-delete',
    'setarch -R rm -rf src': 'recursive-delete',
    'setarch linux64 rm -rf src': 'recursive-delete',
    'linux64 rm -rf src': 'recursive-delete',
    'linux32 rm -rf src': 'recursive-delete',
    'unshare --user rm -rf src': 'recursive-delete',
    'unshare -r rm -rf src': 'recursive-delete',
    'script -c "rm -rf src"': 'recursive-delete',
    'script -q -c "rm -rf src" /dev/null': 'recursive-delete',
    'script -qfc "rm -rf src" /dev/null': 'recursive-delete',
    'script --command "rm -rf src"': 'recursive-delete',
    'ionice git checkout .': 'git-checkout-all',
    'flock . git checkout .': 'git-checkout-all',
    'script -c "git checkout -- ."': 'git-checkout-all',
    'ionice cat .env': 'print-env',
    'sudo ionice rm -rf src': 'recursive-delete',
    'choom -n 0 -- rm -rf src': 'recursive-delete',
    'choom -n 0 rm -rf src': 'recursive-delete',
    'choom --adjust 0 -- rm -rf src': 'recursive-delete',
    'choom --adjust=0 rm -rf src': 'recursive-delete',
    'choom -n0 rm -rf src': 'recursive-delete',
    'watch rm -rf src': 'recursive-delete',
    'watch -n 1 rm -rf src': 'recursive-delete',
    'watch -- rm -rf src': 'recursive-delete',
    "watch 'rm -rf src'": 'recursive-delete',
    'watch -x rm -rf src': 'recursive-delete',
    'watch -n1 -x rm -rf src': 'recursive-delete',
    "capsh -- -c 'rm -rf src'": 'recursive-delete',
    "capsh -+ -c 'rm -rf src'": 'recursive-delete',
    "capsh --shell=/bin/bash -- -c 'rm -rf src'": 'recursive-delete',
    'choom -n 0 -- git checkout .': 'git-checkout-all',
    "capsh -- -c 'git checkout -- .'": 'git-checkout-all',
    'choom -n 0 -- cat .env': 'print-env',
    'watch cat .env': 'print-env',
    "watch 'cat .env'": 'print-env',
    "capsh -- -c 'cat .env'": 'print-env',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  assert.equal(
    rule(bash('unshare --user --wd /work/app rm -rf src', posixRoot, '/tmp/agent')),
    'recursive-delete',
  );

  for (const command of [
    'flock . git status',
    'ionice rm -rf node_modules',
    'ionice -p 1',
    'taskset -p 1',
    'chrt -p 1',
    'prlimit -p 1',
    'setpriv --dump',
    'linux64 git status',
    'script -c "git status"',
    'unshare --user --wd /tmp rm -rf /tmp/scratch',
    'choom -p 1',
    'choom -n 0 -p 1',
    'choom -n 0 -- rm -rf node_modules',
    'watch -n 1 git status',
    'watch -d ls',
    'watch -x git status',
    'capsh --print',
    'capsh --current',
    "capsh -- -c 'git status'",
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('package runners cannot hide deletes, discards, or secret prints', () => {
  const blocked = {
    'npx rm -rf src': 'recursive-delete',
    'npx -- rm -rf src': 'recursive-delete',
    'npx --yes -- rm -rf src': 'recursive-delete',
    'npx --yes rm -rf src': 'recursive-delete',
    'npx -y -- rm -rf src': 'recursive-delete',
    'npx -q -- rm -rf src': 'recursive-delete',
    'npx --silent -- rm -rf src': 'recursive-delete',
    'npx --no-install -- rm -rf src': 'recursive-delete',
    'npx --package cowsay -- rm -rf src': 'recursive-delete',
    'npx --package=cowsay -- rm -rf src': 'recursive-delete',
    'npx -p cowsay -- rm -rf src': 'recursive-delete',
    "npx -c 'rm -rf src'": 'recursive-delete',
    "npx --call 'rm -rf src'": 'recursive-delete',
    'npm exec -- rm -rf src': 'recursive-delete',
    'npm x -- rm -rf src': 'recursive-delete',
    'npm --silent exec -- rm -rf src': 'recursive-delete',
    'npm -s exec -- rm -rf src': 'recursive-delete',
    'npm --silent x -- rm -rf src': 'recursive-delete',
    'npm exec --yes -- rm -rf src': 'recursive-delete',
    'npm exec --ignore-scripts -- rm -rf src': 'recursive-delete',
    'npm --userconfig /dev/null exec -- rm -rf src': 'recursive-delete',
    "npm exec -c 'rm -rf src'": 'recursive-delete',
    'yarn exec -- rm -rf src': 'recursive-delete',
    'yarn --silent exec -- rm -rf src': 'recursive-delete',
    'yarn -s exec -- rm -rf src': 'recursive-delete',
    'pnpm exec rm -rf src': 'recursive-delete',
    'pnpm exec -- rm -rf src': 'recursive-delete',
    'pnpm --silent exec rm -rf src': 'recursive-delete',
    'sudo npx -- rm -rf src': 'recursive-delete',
    'npx --yes -- git checkout .': 'git-checkout-all',
    'npm exec -- git checkout .': 'git-checkout-all',
    'yarn exec -- git checkout .': 'git-checkout-all',
    'pnpm exec git checkout .': 'git-checkout-all',
    'npx --yes -- cat .env': 'print-env',
    'npm exec -- cat .env': 'print-env',
    'yarn exec -- cat .env': 'print-env',
    'pnpm exec cat .env': 'print-env',
    "npx -c 'cat .env'": 'print-env',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    'npx --yes cowsay hi',
    'npx --yes -- git status',
    'npm exec -- git status',
    'npm test',
    'npm exec -- rm -rf node_modules',
    'npx --yes -- rm -rf node_modules',
    'yarn exec -- git status',
    'pnpm exec git status',
    'yarn exec -- rm -rf node_modules',
    'pnpm exec rm -rf node_modules',
    "npx -c 'git status'",
    'npm exec --silent -- git status',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('git worktree remove -f discards uncommitted worktree files', () => {
  for (const command of [
    'git worktree remove -f ../wt',
    'git worktree remove -f -f ../wt',
    'git worktree remove --f ../wt',
    'git worktree remove --fo ../wt',
    'git worktree remove --for ../wt',
    'git worktree remove --forc ../wt',
    'git worktree remove ../wt -f',
    'git worktree remove --no-force -f ../wt',
    'git -C . worktree remove -f ../wt',
    'sudo git worktree remove -f ../wt',
  ]) {
    assert.equal(rule(bash(command)), 'git-worktree-force', command);
  }
  assert.equal(rule(bash('git worktree remove --force ../wt')), 'force');
  for (const command of [
    'git worktree remove ../wt',
    'git worktree remove --no-force ../wt',
    'git worktree remove -f --no-force ../wt',
    'git worktree remove --forc --no-forc ../wt',
    'git worktree list',
    'git worktree add ../wt',
    'git worktree lock ../wt',
    'git commit -m "git worktree remove -f ../wt"',
  ]) {
    assert.equal(bash(command), null, command);
  }
});

test('combined shell checks keep secrets, subshells and written text apart', () => {
  const blocked = {
    'cat < .env': 'print-env',
    'cat <.env.local': 'print-env',
    '(cd /tmp && ls) && rm -rf scratch': 'recursive-delete',
    'echo x | cd /tmp && rm -rf scratch': 'recursive-delete',
    'cd /tmp & rm -rf scratch': 'recursive-delete',
    'sudo cd /tmp && rm -rf scratch': 'recursive-delete',
    'cd dist; git restore ..': 'git-restore-all',
    '(echo "rm -rf src"; echo hi) | bash': 'shell-output',
    'eval "rm -rf" src': 'recursive-delete',
    "git ls-files | xargs sh -c 'rm -rf src'": 'recursive-delete',
    'find . | xargs sudo rm -rf': 'recursive-delete',
    "bash <<'EOF'\nrm -rf src\nEOF": 'recursive-delete',
    "cat <<'EOF' | bash\n$(which rm) -rf src\nEOF": 'shell-output',
    "cat > a.md <<'EOF'\ndon't\nEOF\nrm -rf src": 'recursive-delete',
  };
  for (const [command, expected] of Object.entries(blocked)) {
    assert.equal(rule(bash(command)), expected, command);
  }
  for (const command of [
    "cat > a.md <<'EOF'\n| `foo` | bar |\n| x | bash |\n`guard.mjs` blocks\nEOF",
    '(cd /tmp && rm -rf scratch)',
    'case $(uname) in Linux) echo ok;; esac',
    'find . \\( -name a -o -name b \\) -print',
    'VERSION=$(git describe) npm test',
    'echo $((1 << 3))',
  ]) {
    assert.equal(bash(command), null, command);
  }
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
