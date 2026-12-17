const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Preferences, withWorkspace, timerSettings } = require('../src/preferences');
const { PomodoroTimer } = require('../src/timer');
const { summarizeFocus } = require('../src/focus-history');

const selectedRoutine = {
  id: 'exam', name: '专升本', repeat: true,
  steps: [{ phase: 'focus', minutes: 60 }, { phase: 'shortBreak', minutes: 10 }],
};

function legacySettings() {
  return {
    focus: 42, shortBreak: 7, longBreak: 13, preset: 'custom', mode: 'manual',
    routines: [selectedRoutine], routineId: selectedRoutine.id,
  };
}

test('older selections and user timings become editable activities without losing named routines', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-activities-'));
  const preferences = new Preferences(directory, '');
  fs.writeFileSync(preferences.settingsPath, JSON.stringify(legacySettings()));
  const settings = withWorkspace(preferences.load());
  assert.equal(settings.workspace.activityId, 'exam');
  assert.deepEqual(timerSettings(settings).routine.steps, selectedRoutine.steps);
  const custom = settings.workspace.routines.find(({ id }) => id === 'preset-custom');
  assert.deepEqual(custom.steps.map(({ minutes }) => minutes), [42, 7, 42, 7, 42, 7, 42, 13]);

  const activity = { id: 'math', name: '数学', routineId: selectedRoutine.id };
  settings.workspace.activities.push(activity);
  preferences.save(settings);
  assert.deepEqual(preferences.load().workspace, settings.workspace);
  const invalid = structuredClone(settings);
  invalid.workspace.activities.at(-1).routineId = 'missing';
  assert.throws(() => preferences.save(invalid), /有效的计时流程/);
  assert.deepEqual(preferences.load().workspace.activities.at(-1), activity);
});

test('the single switch continues across each stage and into the next selected activity', () => {
  const settings = withWorkspace(legacySettings());
  settings.mode = 'auto';
  let now = 0;
  const timer = new PomodoroTimer(timerSettings(settings), () => now);
  timer.start();
  settings.workspace.activityId = 'preset-deep';
  timer.setSettings(timerSettings(settings));
  assert.equal(timer.snapshot().pendingPreset, true);
  now += 60 * 60_000;
  assert.deepEqual(timer.advance().focus, { activityId: 'exam', activityName: '专升本', minutes: 60, endedAt: now });
  assert.equal(timer.advance(), null);
  assert.equal(timer.snapshot().status, 'running');
  assert.equal(timer.snapshot().duration, 10 * 60_000);
  assert.equal(timer.skipRest(), true);
  assert.equal(timer.snapshot().activity.name, '长专注');
  assert.equal(timer.snapshot().status, 'running');
  assert.equal(timer.snapshot().duration, 50 * 60_000);
});

test('manual mode waits between stages and after the entire flow, even for a migrated repeating flow', () => {
  const settings = withWorkspace(legacySettings());
  let now = 0;
  const timer = new PomodoroTimer(timerSettings(settings), () => now);
  timer.start();
  now = 60 * 60_000;
  assert.equal(timer.advance().focus.minutes, 60);
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().phase, 'shortBreak');
  timer.start();
  now += 10 * 60_000;
  assert.equal(timer.advance().focus, undefined);
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().phase, 'focus');
  timer.start();
  now += 30_000;
  timer.restart();
  assert.equal(timer.advance(), null);
  assert.equal(timer.snapshot().remaining, 60 * 60_000);
});

test('persisted statistics use the local reporting day, including early morning and renamed activities', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-history-'));
  const preferences = new Preferences(directory, '');
  assert.deepEqual(preferences.loadFocusHistory(), []);
  const workspace = { dayStart: '04:00', activities: [{ id: 'exam', name: '新名称' }] };
  const date = (day, hour) => new Date(2026, 11, day, hour).getTime();
  const records = [[2, 3], [8, 2], [8, 4]].map(([day, hour]) => ({
    activityId: 'exam', activityName: '旧名称', minutes: 25, endedAt: date(day, hour),
  }));
  preferences.saveFocusHistory(records);
  const report = summarizeFocus(new Preferences(directory, '').loadFocusHistory(), workspace, date(8, 5));
  assert.equal(report.today.count, 1);
  assert.equal(report.days.at(-2).minutes, 25);
  assert.deepEqual(report.week, { count: 2, minutes: 50 });
  assert.equal(report.activities[0].name, '新名称');
  assert.equal(summarizeFocus(records, { ...workspace, dayStart: '00:00' }, date(8, 5)).today.count, 2);
});
