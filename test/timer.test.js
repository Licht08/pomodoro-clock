const test = require('node:test');
const assert = require('node:assert/strict');
const { PomodoroTimer } = require('../src/timer');

const MINUTE = 60_000;
const DEFAULTS = { focus: 25, shortBreak: 5, longBreak: 15, mode: 'manual' };

function harness(settings = {}) {
  let now = 100;
  const timer = new PomodoroTimer({ ...DEFAULTS, ...settings }, () => now);
  return { timer, move: (milliseconds) => { now += milliseconds; } };
}

test('manual countdown pauses and resumes against the deadline', () => {
  const { timer, move } = harness();
  timer.start();
  move(24 * MINUTE);
  timer.pause();
  move(10 * MINUTE);
  assert.equal(timer.snapshot().remaining, MINUTE);
  timer.start();
  move(MINUTE - 1);
  assert.equal(timer.advance(), null);
  move(1);
  assert.equal(timer.advance().previous, 'focus');
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().remaining, 5 * MINUTE);
  assert.equal(timer.snapshot().rounds, 1);
  assert.equal(timer.advance(), null);
});

test('the fourth complete focus enters long break and the next set starts at zero', () => {
  const { timer, move } = harness({ focus: 1, shortBreak: 1, longBreak: 2, mode: 'auto' });
  timer.start();
  for (let round = 1; round <= 4; round += 1) {
    move(MINUTE);
    assert.equal(timer.advance().previous, 'focus');
    assert.equal(timer.snapshot().rounds, round);
    assert.equal(timer.snapshot().status, 'running');
    assert.equal(timer.snapshot().phase, round < 4 ? 'shortBreak' : 'longBreak');
    move((round < 4 ? 1 : 2) * MINUTE);
    assert.ok(timer.advance());
  }
  assert.equal(timer.snapshot().phase, 'focus');
  assert.equal(timer.snapshot().rounds, 0);
});

test('sleep past the deadline alerts once and requires a manual start even in auto mode', () => {
  const { timer, move } = harness({ focus: 1, mode: 'auto' });
  timer.start();
  timer.suspend();
  move(90 * MINUTE);
  assert.equal(timer.advance(), null);
  assert.equal(timer.resume().afterSleep, true);
  assert.equal(timer.snapshot().phase, 'shortBreak');
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().rounds, 1);
  assert.equal(timer.resume(), null);
  assert.equal(timer.advance(), null);
});

test('waking before the deadline keeps the original remaining time', () => {
  const { timer, move } = harness();
  timer.start();
  timer.suspend();
  move(10 * MINUTE);
  assert.equal(timer.resume(), null);
  assert.equal(timer.snapshot().remaining, 15 * MINUTE);
  assert.equal(timer.snapshot().status, 'running');
});

test('a new preset applies after both the current focus and its break', () => {
  const { timer, move } = harness();
  timer.start();
  move(MINUTE);
  timer.setSettings({ focus: 2, shortBreak: 3, longBreak: 4, mode: 'manual' });
  assert.equal(timer.snapshot().remaining, 24 * MINUTE);
  timer.pause();
  assert.equal(timer.snapshot().remaining, 24 * MINUTE);
  timer.start();
  move(24 * MINUTE);
  assert.equal(timer.advance().previous, 'focus');
  assert.equal(timer.snapshot().duration, 5 * MINUTE);
  timer.setSettings({ focus: 2, shortBreak: 6, longBreak: 4, mode: 'manual' });
  assert.equal(timer.snapshot().remaining, 5 * MINUTE);
  assert.equal(timer.snapshot().nextMinutes, 2);
  assert.equal(timer.snapshot().pendingPreset, true);
  timer.start();
  move(5 * MINUTE);
  assert.equal(timer.advance().previous, 'shortBreak');
  assert.equal(timer.snapshot().remaining, 2 * MINUTE);
  assert.equal(timer.snapshot().nextMinutes, 6);
  assert.equal(timer.snapshot().pendingPreset, false);
});

test('a preset selected before starting changes the ready countdown without starting it', () => {
  const { timer } = harness({ preset: 'standard' });
  timer.setSettings({ focus: 50, shortBreak: 10, longBreak: 20, mode: 'manual', preset: 'deep' });
  assert.equal(timer.snapshot().remaining, 50 * MINUTE);
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().pendingPreset, false);
});

test('skipping short rest keeps the completed focus credit and applies the queued preset', () => {
  const { timer, move } = harness({ focus: 1 });
  assert.equal(timer.skipRest(), false);
  timer.start();
  move(MINUTE);
  assert.equal(timer.advance().previous, 'focus');
  timer.setSettings({ focus: 2, shortBreak: 3, longBreak: 4, mode: 'manual' });
  assert.equal(timer.skipRest(), true);
  assert.equal(timer.snapshot().remaining, 2 * MINUTE);
  assert.equal(timer.snapshot().phase, 'focus');
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().rounds, 1);
  assert.equal(timer.advance(), null);
});

test('skipping short or long rest honors auto mode and the end of a set', () => {
  const { timer, move } = harness({ focus: 1, mode: 'auto' });
  timer.start();
  for (let round = 1; round <= 4; round += 1) {
    move(MINUTE);
    assert.equal(timer.advance().previous, 'focus');
    assert.equal(timer.snapshot().phase, round === 4 ? 'longBreak' : 'shortBreak');
    timer.pause();
    assert.equal(timer.skipRest(), true);
    assert.equal(timer.snapshot().status, 'running');
    assert.equal(timer.snapshot().remaining, MINUTE);
    assert.equal(timer.snapshot().rounds, round % 4);
  }
});

test('reset abandons only the current attempt without crediting a round', () => {
  const { timer, move } = harness();
  timer.start();
  move(5 * MINUTE);
  timer.reset();
  assert.equal(timer.snapshot().duration, 25 * MINUTE);
  assert.equal(timer.snapshot().rounds, 0);
  assert.equal(timer.snapshot().status, 'ready');
  move(60 * MINUTE);
  assert.equal(timer.advance(), null);
});

const STUDY = {
  id: 'study', name: '专升本复习', repeat: false,
  steps: [
    { phase: 'focus', minutes: 60 }, { phase: 'shortBreak', minutes: 10 },
    { phase: 'focus', minutes: 45 }, { phase: 'longBreak', minutes: 15 },
  ],
};

test('a saved routine plays in order and stops after the last segment with repeat off', () => {
  const { timer, move } = harness({ routine: STUDY, mode: 'auto' });
  assert.equal(timer.snapshot().remaining, 60 * MINUTE);
  assert.equal(timer.snapshot().nextMinutes, 10);
  timer.start();
  move(60 * MINUTE);
  assert.equal(timer.advance().previous, 'focus');
  assert.equal(timer.snapshot().remaining, 10 * MINUTE);
  assert.equal(timer.snapshot().routine.step, 2);
  assert.equal(timer.skipRest(), true);
  assert.equal(timer.snapshot().remaining, 45 * MINUTE);
  assert.equal(timer.snapshot().status, 'running');
  move(45 * MINUTE);
  assert.equal(timer.advance().previous, 'focus');
  assert.equal(timer.snapshot().phase, 'longBreak');
  assert.equal(timer.snapshot().next, null);
  move(15 * MINUTE);
  assert.equal(timer.advance().completedRoutine, STUDY.name);
  assert.equal(timer.snapshot().routineFinished, true);
  assert.equal(timer.snapshot().routine.step, 1);
  assert.equal(timer.snapshot().status, 'ready');
});

test('manual transitions wait between stages and repeat can independently launch the next set', () => {
  const { timer, move } = harness({ routine: { ...STUDY, repeat: true } });
  timer.start();
  move(60 * MINUTE);
  assert.equal(timer.advance().previous, 'focus');
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.skipRest(), true);
  assert.equal(timer.snapshot().status, 'ready');
  timer.start();
  move(45 * MINUTE);
  timer.advance();
  assert.equal(timer.snapshot().nextMinutes, 60);
  assert.equal(timer.skipRest(), true);
  assert.equal(timer.snapshot().routine.step, 1);
  assert.equal(timer.snapshot().status, 'running');
  assert.equal(timer.snapshot().remaining, 60 * MINUTE);
});

test('a queued selection or edit cannot alter a running routine before its final segment', () => {
  const { timer, move } = harness({ routine: { ...STUDY, repeat: true }, mode: 'auto' });
  timer.start();
  const different = {
    id: 'new', name: '新流程', repeat: true,
    steps: [{ phase: 'focus', minutes: 20 }, { phase: 'shortBreak', minutes: 2 }],
  };
  timer.setSettings({ ...DEFAULTS, mode: 'auto', routine: different });
  assert.equal(timer.snapshot().routine.name, STUDY.name);
  assert.equal(timer.snapshot().pendingPreset, true);
  move(60 * MINUTE);
  timer.advance();
  assert.equal(timer.snapshot().remaining, 10 * MINUTE);
  timer.skipRest();
  assert.equal(timer.snapshot().remaining, 45 * MINUTE);
  move(45 * MINUTE);
  timer.advance();
  timer.skipRest();
  assert.equal(timer.snapshot().routine.name, different.name);
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().remaining, 20 * MINUTE);
  timer.start();
  const edited = { ...different, steps: [{ phase: 'focus', minutes: 30 }, different.steps[1]] };
  timer.setSettings({ ...DEFAULTS, mode: 'auto', routine: edited });
  assert.equal(timer.snapshot().pendingPreset, true);
  assert.equal(timer.snapshot().remaining, 20 * MINUTE);
  timer.restart();
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().remaining, 30 * MINUTE);
});

test('reset applies a queued routine immediately, while otherwise resetting only the current stage', () => {
  const { timer, move } = harness({ routine: STUDY });
  timer.start();
  move(10 * MINUTE);
  timer.pause();
  const updated = { ...STUDY, steps: [{ phase: 'focus', minutes: 90 }, ...STUDY.steps.slice(1)] };
  timer.setSettings({ ...DEFAULTS, routine: updated });
  assert.equal(timer.snapshot().pendingPreset, true);
  timer.resetCurrentOrApplyPending();
  assert.equal(timer.snapshot().routine.step, 1);
  assert.equal(timer.snapshot().remaining, 90 * MINUTE);
  assert.equal(timer.snapshot().pendingPreset, false);

  timer.start();
  move(10 * MINUTE);
  timer.resetCurrentOrApplyPending();
  assert.equal(timer.snapshot().routine.step, 1);
  assert.equal(timer.snapshot().remaining, 90 * MINUTE);
});

test('a built-in preset runs its attached rest before a queued named routine', () => {
  const { timer, move } = harness();
  timer.start();
  timer.setSettings({ ...DEFAULTS, routine: STUDY });
  assert.equal(timer.snapshot().pendingPreset, true);
  move(25 * MINUTE);
  timer.advance();
  assert.equal(timer.snapshot().remaining, 5 * MINUTE);
  assert.equal(timer.snapshot().routine, null);
  timer.skipRest();
  assert.equal(timer.snapshot().routine.step, 1);
  assert.equal(timer.snapshot().remaining, 60 * MINUTE);
  assert.equal(timer.snapshot().status, 'ready');
});

test('wake-up never auto-starts another run of a repeating routine', () => {
  const single = { ...STUDY, repeat: true, steps: [{ phase: 'focus', minutes: 1 }] };
  const { timer, move } = harness({ routine: single, mode: 'auto' });
  timer.start();
  timer.suspend();
  move(10 * MINUTE);
  assert.deepEqual(timer.resume(), { id: 2, previous: 'focus', afterSleep: true, completedRoutine: STUDY.name });
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.resume(), null);
});
