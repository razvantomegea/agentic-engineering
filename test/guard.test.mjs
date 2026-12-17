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
  assert.equal(bash('rm -r src/file.txt'), null, 'not forced');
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
