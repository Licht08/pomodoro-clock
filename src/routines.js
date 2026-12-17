const MIN_MINUTES = 1;
const MAX_MINUTES = 180;
const MAX_STEPS = 40;
const NAME_LENGTH = 48;
const ID_PATTERN = /^[a-z0-9-]{1,64}$/i;
const phases = new Set(['focus', 'shortBreak', 'longBreak']);

function validMinutes(value) {
  return Number.isInteger(value) && value >= MIN_MINUTES && value <= MAX_MINUTES;
}

function readRoutine(draft, id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('流程编号无效。');
  const name = typeof draft?.name === 'string' ? draft.name.trim() : '';
  if (!name || name.length > NAME_LENGTH) throw new Error(`请输入 1–${NAME_LENGTH} 个字符的流程名称。`);
  if (!Array.isArray(draft.steps) || draft.steps.length === 0 || draft.steps.length > MAX_STEPS) {
    throw new Error(`流程需要 1–${MAX_STEPS} 段计时。`);
  }
  const steps = Array.from(draft.steps, (step, index) => {
    if (!phases.has(step?.phase) || !validMinutes(step.minutes)) {
      throw new Error(`第 ${index + 1} 段的类型或时长无效，时长须为 ${MIN_MINUTES}–${MAX_MINUTES} 分钟内的整数。`);
    }
    return { phase: step.phase, minutes: step.minutes };
  });
  if (!steps.some((step) => step.phase === 'focus')) throw new Error('每套流程至少需要一段专注。');
  return { id, name, steps, repeat: draft.repeat === true };
}

function readSavedRoutines(saved) {
  if (!Array.isArray(saved)) return [];
  const routines = new Map();
  for (const value of saved) {
    try {
      const routine = readRoutine(value, value?.id);
      if (!routines.has(routine.id)) routines.set(routine.id, routine);
    } catch {
      // A damaged entry should not prevent loading other routines or settings.
    }
  }
  return [...routines.values()];
}

function sameRoutine(first, second) {
  if (!first || !second) return !first && !second;
  return first.id === second.id && first.name === second.name && first.repeat === second.repeat &&
    first.steps.length === second.steps.length && first.steps.every((step, index) =>
      step.phase === second.steps[index].phase && step.minutes === second.steps[index].minutes);
}

module.exports = {
  MIN_MINUTES, MAX_MINUTES, MAX_STEPS, NAME_LENGTH, ID_PATTERN, validMinutes, readRoutine, readSavedRoutines, sameRoutine,
};
