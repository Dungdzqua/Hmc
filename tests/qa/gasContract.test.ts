import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

describe('GAS Backend & Infrastructure Contract (QA)', () => {
  it('gas/Code.gs parses cleanly with vm.Script and implements all 17 actions & security primitives', () => {
    const codePath = path.join(ROOT, 'gas', 'Code.gs');
    expect(fs.existsSync(codePath)).toBe(true);

    const code = fs.readFileSync(codePath, 'utf-8');
    expect(() => new vm.Script(code, { filename: 'gas/Code.gs' })).not.toThrow();

    const requiredActions = [
      'auth.login',
      'auth.me',
      'members.list',
      'members.save',
      'members.delete',
      'attendance.getByDate',
      'attendance.saveBatch',
      'attendance.deleteDate',
      'fund.getOverview',
      'fund.markMonthlyPaid',
      'fund.unmarkMonthlyPaid',
      'fund.addTransaction',
      'fund.updateTransaction',
      'fund.deleteTransaction',
      'users.list',
      'users.save',
      'users.delete',
    ];

    for (const action of requiredActions) {
      expect(code).toContain(`'${action}'`);
    }

    expect(code).toContain('LockService.getScriptLock()');
    expect(code).toContain('computeHmacSha256Signature');
    expect(code).toContain('DigestAlgorithm.SHA_256');
    expect(code).toContain('PropertiesService.getScriptProperties()');

    for (const sheetName of ['Members', 'Attendance', 'MonthlyFees', 'FundTransactions', 'Users']) {
      expect(code).toContain(`'${sheetName}'`);
    }
  });

  it('vite.config.ts sets base: "/Hmc/" and GitHub Actions workflow exists', () => {
    const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteConfig).toMatch(/base:\s*['"]\/Hmc\/['"]/);

    const workflowPath = path.join(ROOT, '.github', 'workflows', 'deploy.yml');
    expect(fs.existsSync(workflowPath)).toBe(true);
    const workflow = fs.readFileSync(workflowPath, 'utf-8');
    expect(workflow).toContain('npm test');
    expect(workflow).toContain('npm run build');
    expect(workflow).toContain('./dist');
  });

  it('scripts/auto-push.mjs --dry-run rejects when SYNC_STATE.md is not STATUS: TASK_DONE', () => {
    const scriptPath = path.join(ROOT, 'scripts', 'auto-push.mjs');
    expect(fs.existsSync(scriptPath)).toBe(true);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hmc-autopush-test-'));
    try {
      fs.mkdirSync(path.join(tempDir, '.gitignore'), { recursive: true });
      fs.writeFileSync(
        path.join(tempDir, '.gitignore', 'SYNC_STATE.md'),
        'STATUS: IDLE\nTASK: None\n',
        'utf-8',
      );
      fs.writeFileSync(
        path.join(tempDir, '.gitignore', 'BUG_REPORT.md'),
        '# BUG REPORT\n',
        'utf-8',
      );

      const res = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
        cwd: tempDir,
        encoding: 'utf-8',
      });

      expect(res.status).not.toBe(0);
      expect((res.stderr || '') + (res.stdout || '')).toContain('TASK_DONE');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
