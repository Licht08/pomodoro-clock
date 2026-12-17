const { ID_PATTERN, NAME_LENGTH, readRoutine } = require('./routines');

function readWorkspace(draft) {
  if (!Array.isArray(draft?.routines) || !Array.isArray(draft.activities) || !draft.activities.length) {
    throw new Error('至少需要保留一个活动和一套计时流程。');
  }
  const routines = draft.routines.map((routine) => readRoutine(routine, routine?.id));
  const routineIds = new Set(routines.map(({ id }) => id));
  if (routineIds.size !== routines.length) throw new Error('存在重复的流程编号。');

  const activities = draft.activities.map((activity) => {
    const { id, routineId } = activity ?? {};
    const name = typeof activity?.name === 'string' ? activity.name.trim() : '';
    if (typeof id !== 'string' || !ID_PATTERN.test(id) || !routineIds.has(routineId)) {
      throw new Error('活动须绑定一套有效的计时流程。');
    }
    if (!name || name.length > NAME_LENGTH) throw new Error(`请输入 1–${NAME_LENGTH} 个字符的活动名称。`);
    return { id, name, routineId };
  });
  const activityIds = new Set(activities.map(({ id }) => id));
  if (activityIds.size !== activities.length || !activityIds.has(draft.activityId)) {
    throw new Error('请选择有效的活动。');
  }
  if (typeof draft.dayStart !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft.dayStart)) {
    throw new Error('请输入有效的一天开始时间。');
  }
  return { routines, activities, activityId: draft.activityId, dayStart: draft.dayStart };
}

function migrateWorkspace(settings, presets) {
  const routines = [...settings.routines];
  const activities = routines.map(({ id, name }) => ({ id, name, routineId: id }));
  const builtInActivities = [
    ['standard', '标准', presets.standard],
    ['deep', '长专注', presets.deep],
    ['custom', '自定义', settings],
  ].map(([preset, name, times]) => {
    let id = `preset-${preset}`;
    for (let suffix = 2; routines.some((routine) => routine.id === id); suffix += 1) id = `preset-${preset}-${suffix}`;
    const label = routines.some((routine) => routine.name === name) ? `${name}（预设）` : name;
    const steps = Array.from({ length: 4 }, (_, index) => [
      { phase: 'focus', minutes: times.focus },
      index === 3 ? { phase: 'longBreak', minutes: times.longBreak } : { phase: 'shortBreak', minutes: times.shortBreak },
    ]).flat();
    routines.push({ id, name: label, steps, repeat: false });
    return { id, name: label, routineId: id };
  });
  const activePreset = { standard: 0, deep: 1, custom: 2 }[settings.preset];
  return {
    routines,
    activities: [...builtInActivities, ...activities],
    activityId: settings.routineId ?? builtInActivities[activePreset].id,
    dayStart: '00:00',
  };
}

module.exports = { readWorkspace, migrateWorkspace };
