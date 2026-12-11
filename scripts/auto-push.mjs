#!/usr/bin/env node
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');

let customMessage = '';
const msgIdx = args.findIndex((a) => a === '-m' || a === '--message');
if (msgIdx !== -1 && args[msgIdx + 1]) {
  customMessage = args[msgIdx + 1];
}

function fail(message) {
  console.error(`\n[auto-push] BLOCKED: ${message}`);
  process.exit(1);
}

function info(message) {
  console.log(`[auto-push] ${message}`);
}

function runCommand(cmd, commandArgs, options = {}) {
  const needsShell = process.platform === 'win32' && (cmd === 'npm' || cmd === 'npx');
  const result = spawnSync(cmd, commandArgs, {
    cwd: ROOT,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf-8',
    shell: needsShell,
  });
  if (result.status !== 0) {
    const detail = options.capture ? (result.stderr || result.stdout || '') : '';
    fail(`Command failed (${cmd} ${commandArgs.join(' ')})${detail ? `: ${detail.trim()}` : ''}`);
  }
  return result.stdout || '';
}

function checkSyncAndBugReports() {
  const syncPath = path.join(ROOT, '.gitignore', 'SYNC_STATE.md');
  const bugPath = path.join(ROOT, '.gitignore', 'BUG_REPORT.md');

  if (!fs.existsSync(syncPath)) {
    fail('Missing .gitignore/SYNC_STATE.md');
  }
  const syncContent = fs.readFileSync(syncPath, 'utf-8');
  if (!/^\s*STATUS:\s*TASK_DONE\b/m.test(syncContent)) {
    const statusLine = syncContent.split(/\r?\n/).find((l) => l.includes('STATUS:')) || '(none)';
    fail(`.gitignore/SYNC_STATE.md must have STATUS: TASK_DONE (found: ${statusLine.trim()})`);
  }
  info('SYNC_STATE.md verified: STATUS: TASK_DONE');

  if (!fs.existsSync(bugPath)) {
    fail('Missing .gitignore/BUG_REPORT.md');
  }
  const bugContent = fs.readFileSync(bugPath, 'utf-8');
  if (/\[OPEN\]/i.test(bugContent)) {
    fail('.gitignore/BUG_REPORT.md still contains [OPEN] issues. Resolve all bugs before releasing.');
  }
  info('BUG_REPORT.md verified: 0 [OPEN] issues');
}

function checkGitExclude() {
  const excludePath = path.join(ROOT, '.git', 'info', 'exclude');
  if (!fs.existsSync(excludePath)) {
    fail('Missing .git/info/exclude');
  }
  const lines = fs
    .readFileSync(excludePath, 'utf-8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const requiredPatterns = ['node_modules/', 'dist/', '.env*', '.gitignore/'];
  const missing = requiredPatterns.filter((p) => !lines.includes(p));
  if (missing.length > 0) {
    fail(`.git/info/exclude is missing required patterns: ${missing.join(', ')}`);
  }
  info(`.git/info/exclude verified (${requiredPatterns.join(', ')})`);
}

function findForbiddenPaths(filePaths) {
  const forbidden = [];
  for (const raw of filePaths) {
    const file = raw.replace(/\\/g, '/').trim();
    if (!file) continue;
    if (
      file === 'node_modules' ||
      file.startsWith('node_modules/') ||
      file === 'dist' ||
      file.startsWith('dist/') ||
      file === '.gitignore' ||
      file.startsWith('.gitignore/') ||
      /(^|\/)\.env($|\.)/i.test(file) ||
      /\.(pem|key|p12|pfx)$/i.test(file) ||
      /(^|\/)(id_rsa|id_ed25519|credentials\.json|service-account.*\.json)$/i.test(file)
    ) {
      forbidden.push(file);
    }
  }
  return forbidden;
}

function checkNoForbiddenTrackedOrUntracked() {
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf-8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const statusOut = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf-8' })
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.slice(3).replace(/^"|"$/g, ''));

  const forbidden = findForbiddenPaths([...tracked, ...statusOut]);
  if (forbidden.length > 0) {
    fail(`Forbidden or secret files detected in git scope: ${forbidden.join(', ')}`);
  }
  info('Git safety check passed: no excluded/secret files tracked or visible');
}

function main() {
  info(`Starting release pipeline${isDryRun ? ' (DRY RUN)' : ''}...`);

  // 1. Check SYNC_STATE.md and BUG_REPORT.md
  checkSyncAndBugReports();

  // 2. Check .git/info/exclude and git safety before running tests/build
  checkGitExclude();
  checkNoForbiddenTrackedOrUntracked();

  // 3. Run npm test and npm run build
  info('Running npm test...');
  runCommand('npm', ['test']);

  info('Running npm run build...');
  runCommand('npm', ['run', 'build']);

  // 4. Re-check git safety after build creates dist/
  checkNoForbiddenTrackedOrUntracked();

  const commitMessage =
    customMessage || `chore(release): build and deploy HMC Club Management (${new Date().toISOString().slice(0, 10)})`;

  if (isDryRun) {
    info('DRY RUN complete. All gates passed.');
    info(`Would execute: git add -A && git commit -m "${commitMessage}" && git push origin main`);
    return;
  }

  // 5. Stage, verify staged files, commit, and push
  runCommand('git', ['add', '-A']);

  const staged = execSync('git diff --cached --name-only', { cwd: ROOT, encoding: 'utf-8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const forbiddenStaged = findForbiddenPaths(staged);
  if (forbiddenStaged.length > 0) {
    try {
      execSync('git reset', { cwd: ROOT, stdio: 'ignore' });
    } catch {
      // ignore reset failure
    }
    fail(`Forbidden or secret files were staged and have been unstaged: ${forbiddenStaged.join(', ')}`);
  }

  if (staged.length > 0) {
    info(`Committing ${staged.length} file(s)...`);
    runCommand('git', ['commit', '-m', commitMessage]);
  } else {
    info('No new file changes to commit; checking remote push...');
  }

  info('Pushing to origin main...');
  runCommand('git', ['push', 'origin', 'main']);
  info('Release push completed successfully!');
}

main();
