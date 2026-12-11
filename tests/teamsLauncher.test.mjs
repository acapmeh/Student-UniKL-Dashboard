import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MS_TEAMS_APP_URL,
  MS_TEAMS_WEB_FALLBACK_URL,
} from '../.tmp-test/lib/teamsLauncher.js';

test('MS Teams launcher exports deep link scheme and web fallback URLs', () => {
  assert.equal(MS_TEAMS_APP_URL, 'msteams://teams.microsoft.com/');
  assert.equal(MS_TEAMS_WEB_FALLBACK_URL, 'https://teams.microsoft.com/');
});

test('TodaySchedule and NextClassTopBar Join Teams links use MS_TEAMS_APP_URL rather than web URL', () => {
  const repoRoot = process.cwd();
  const todaySchedule = fs.readFileSync(
    path.join(repoRoot, 'components', 'DashboardHome', 'TodaySchedule.tsx'),
    'utf8'
  );
  const nextClassTopBar = fs.readFileSync(
    path.join(repoRoot, 'components', 'Dashboard', 'NextClassTopBar.tsx'),
    'utf8'
  );
  const quickLaunchDock = fs.readFileSync(
    path.join(repoRoot, 'components', 'Dashboard', 'QuickLaunchDock.tsx'),
    'utf8'
  );

  assert.ok(todaySchedule.includes('MS_TEAMS_APP_URL'));
  assert.ok(!todaySchedule.includes('href="https://teams.microsoft.com/"'));

  assert.ok(nextClassTopBar.includes('MS_TEAMS_APP_URL'));
  assert.ok(!nextClassTopBar.includes('href="https://teams.microsoft.com/"'));

  assert.ok(quickLaunchDock.includes('MS_TEAMS_APP_URL'));
  assert.ok(quickLaunchDock.includes('MS_TEAMS_WEB_FALLBACK_URL'));
});
