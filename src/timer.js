const { sameTiming } = require('./preferences');
const { sameRoutine } = require('./routines');

const MINUTE = 60_000;
const ROUNDS_PER_SET = 4;

class PomodoroTimer {
  constructor(settings, now = Date.now) {
    this.settings = settings;
    this.cycleSettings = null;
    this.now = now;
    this.sequence = 0;
    this.suspended = false;
    this.loadSelectedPlan();
  }

  loadSelectedPlan() {
    this.routine = this.settings.routine ?? null;
    this.activity = this.settings.activity ?? null;
    this.routineIndex = 0;
    this.routineStarted = false;
    this.routineFinished = false;
    this.cycleSettings = null;
    this.rounds = 0;
    this.phase = this.routine?.steps[0].phase ?? 'focus';
    this.reset();
  }

  nextPhase() {
    if (this.phase !== 'focus') return 'focus';
    return this.rounds + 1 === ROUNDS_PER_SET ? 'longBreak' : 'shortBreak';
  }

  snapshot() {
    const effectiveSettings = this.cycleSettings ?? this.settings;
    const nextStep = this.routine
      ? this.routine.steps[this.routineIndex + 1] ?? this.repeatingRoutine()?.steps[0]
      : null;
    const next = this.routine ? nextStep?.phase ?? null : this.nextPhase();
    const timeLeft = this.status === 'running' ? this.deadline - this.now() : this.remaining;
    return {
      phase: this.phase,
      sequence: this.sequence,
      status: this.status,
      rounds: this.rounds,
      remaining: Math.max(0, Math.min(this.duration, timeLeft)),
      duration: this.duration,
      next,
      nextMinutes: this.routine ? nextStep?.minutes ?? null
        : (next === 'focus' ? this.settings : effectiveSettings)[next],
      preset: this.settings.preset,
      pendingPreset: this.routine
        ? this.routineStarted && !this.matchesSelectedPlan()
        : this.cycleSettings !== null && (
          Boolean(this.settings.routine) || effectiveSettings.preset !== this.settings.preset ||
          !sameTiming(effectiveSettings, this.settings)
        ),
      routine: this.routine && {
        id: this.routine.id, name: this.routine.name, step: this.routineIndex + 1,
        total: this.routine.steps.length, started: this.routineStarted,
      },
      routineFinished: this.routineFinished,
      activity: this.activity,
    };
  }

  matchesSelectedPlan() {
    return this.activity?.id === this.settings.activity?.id && this.activity?.name === this.settings.activity?.name &&
      sameRoutine(this.routine, this.settings.routine);
  }

  setSettings(settings) {
    this.settings = settings;
    if (!this.cycleSettings && !this.routineStarted && !this.matchesSelectedPlan()) {
      this.loadSelectedPlan();
      return;
    }
    if (this.status === 'ready') {
      this.remaining = this.duration = this.phaseMinutes() * MINUTE;
    }
  }

  start() {
    if (this.suspended || this.status === 'running') return;
    if (this.routine) this.routineStarted = true;
    else if (this.phase === 'focus' && this.cycleSettings === null) this.cycleSettings = this.settings;
    this.routineFinished = false;
    this.deadline = this.now() + this.remaining;
    this.status = 'running';
  }

  pause() {
    if (this.suspended || this.status !== 'running') return;
    this.remaining = this.snapshot().remaining;
    this.status = 'paused';
  }

  reset() {
    this.sequence += 1;
    this.status = 'ready';
    this.deadline = null;
    this.remaining = this.duration = this.phaseMinutes() * MINUTE;
  }

  restart() {
    if (this.routine) this.loadSelectedPlan();
    else {
      this.routineFinished = false;
      this.reset();
    }
  }

  resetCurrentOrApplyPending() {
    if (this.snapshot().pendingPreset) this.loadSelectedPlan();
    else this.reset();
  }

  phaseMinutes() {
    if (this.routine) return this.routine.steps[this.routineIndex].minutes;
    return (this.cycleSettings ?? this.settings)[this.phase];
  }

  advance(afterSleep = false) {
    if (this.suspended || this.status !== 'running' || this.deadline > this.now()) return null;
    const previous = this.phase;
    const focus = previous === 'focus' && this.activity && {
      activityId: this.activity.id, activityName: this.activity.name, minutes: this.duration / MINUTE, endedAt: this.deadline,
    };
    const completedRoutine = this.enterNextPhase(!afterSleep);
    return { id: this.sequence, previous, afterSleep, completedRoutine, ...(focus ? { focus } : {}) };
  }

  skipRest() {
    if (this.suspended || this.phase === 'focus') return false;
    this.enterNextPhase(true);
    return true;
  }

  enterNextPhase(allowAutoStart) {
    if (this.routine) return this.advanceRoutine(allowAutoStart);
    const previous = this.phase;
    this.phase = this.nextPhase();
    if (previous === 'focus') this.rounds += 1;
    if (previous === 'longBreak') this.rounds = 0;
    if (this.phase === 'focus' && this.settings.routine) this.loadSelectedPlan();
    else {
      if (this.phase === 'focus') this.cycleSettings = null;
      this.reset();
    }
    if (this.settings.mode === 'auto' && allowAutoStart) this.start();
    return null;
  }

  repeatingRoutine() {
    const selected = this.settings.routine;
    if (this.activity) return this.settings.mode === 'auto' ? selected : null;
    return selected?.id === this.routine.id && selected.repeat ? selected : null;
  }

  advanceRoutine(allowAutoStart) {
    const next = this.routine.steps[this.routineIndex + 1];
    if (next) {
      this.routineStarted = true;
      this.routineIndex += 1;
      this.phase = next.phase;
      this.reset();
      if (allowAutoStart && this.settings.mode === 'auto') this.start();
      return null;
    }
    const name = this.routine.name;
    const repeat = this.repeatingRoutine();
    this.loadSelectedPlan();
    this.routineFinished = true;
    if (allowAutoStart && repeat) this.start();
    return name;
  }

  suspend() {
    this.suspended = true;
  }

  resume() {
    this.suspended = false;
    return this.advance(true);
  }
}

module.exports = { PomodoroTimer, ROUNDS_PER_SET };
