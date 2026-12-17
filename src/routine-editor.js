const phaseLabels = { focus: '专注', shortBreak: '短休', longBreak: '长休' };

// Give the closed picker a truncatable label while keeping full names in its menu.
function setNamedOptions(select, options) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(document.createElement('selectedcontent'));
  select.replaceChildren(button, ...options);
}

function formatDuration(minutes) {
  if (minutes < 60) return minutes + ' 分钟';
  const hours = Math.floor(minutes / 60) + ' 小时';
  return minutes % 60 ? hours + ' ' + minutes % 60 + ' 分钟' : hours;
}

function createRoutineEditor(onChange) {
  const find = (id) => document.getElementById(id);
  const activityChoice = find('edit-activity');
  const routineChoice = find('edit-routine');
  const activityName = find('activity-name');
  const routineName = find('routine-name');
  const timeline = find('timeline');
  const stepEdit = find('step-edit');
  const phaseField = find('step-phase');
  const minutesField = find('step-minutes');
  const left = find('step-left');
  const right = find('step-right');
  const remove = find('step-remove');
  const addButtons = [...document.querySelectorAll('[data-add-step]')];
  const defaultMinutes = { focus: 25, shortBreak: 5, longBreak: 15 };
  const pixelsPerMinute = 1.65;
  let workspace;
  let activity;
  let routine;
  let maxSteps;
  let selected = -1;

  function refreshChoices() {
    setNamedOptions(activityChoice, [
      ...workspace.activities.map(({ id, name }) => new Option(name || '未命名活动', id)),
      new Option('＋ 新建活动', ''),
    ]);
    activityChoice.value = activity.id;
    setNamedOptions(routineChoice, [
      ...workspace.routines.map(({ id, name }) => new Option(name || '未命名流程', id)),
      new Option('＋ 新建流程', ''),
    ]);
    routineChoice.value = routine.id;
    const usage = workspace.activities.filter(({ routineId }) => routineId === routine.id).length;
    find('routine-usage').textContent = usage + ' 个活动在使用';
  }

  function showTotals() {
    const total = routine.steps.reduce((sum, step) => sum + step.minutes, 0);
    const focus = routine.steps.reduce((sum, step) => sum + (step.phase === 'focus' ? step.minutes : 0), 0);
    const valid = routine.steps.every(({ minutes }) => Number.isInteger(minutes) && minutes >= 1 && minutes <= 180);
    find('total-duration').textContent = valid ? '一轮共 ' + formatDuration(total) : '请输入 1–180 分钟内的整数';
    find('focus-duration').textContent = valid ? '专注 ' + formatDuration(focus) : '';
    find('rest-duration').textContent = valid ? '休息 ' + formatDuration(total - focus) : '';
  }

  function updateCard(card, step, index) {
    card.dataset.phase = step.phase;
    card.style.setProperty('--card-width', (76 + (Number.isFinite(step.minutes) ? step.minutes : 1) * pixelsPerMinute) + 'px');
    card.querySelector('strong').textContent = Number.isFinite(step.minutes) ? step.minutes : '—';
    card.querySelector('.step-label').textContent = phaseLabels[step.phase];
    card.querySelector('.step-select').setAttribute('aria-label', '第 ' + (index + 1) + ' 段 ' + phaseLabels[step.phase] +
      (Number.isFinite(step.minutes) ? ' ' + step.minutes + ' 分钟' : ''));
  }

  function selectStep(index, reveal = false) {
    selected = index;
    const step = routine.steps[index];
    stepEdit.hidden = !step;
    find('step-hint').hidden = Boolean(step);
    [...timeline.children].forEach((card, position) => {
      card.querySelector('.step-select').setAttribute('aria-pressed', String(position === index));
    });
    if (!step) return;
    phaseField.value = step.phase;
    minutesField.value = Number.isFinite(step.minutes) ? step.minutes : '';
    left.disabled = index === 0;
    right.disabled = index === routine.steps.length - 1;
    remove.disabled = routine.steps.length === 1;
    if (reveal) timeline.children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function addResizeHandle(handle, card, step, index) {
    let drag;
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      selectStep(index);
      drag = { x: event.clientX, minutes: Number.isFinite(step.minutes) ? step.minutes : 1 };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!drag || !handle.hasPointerCapture(event.pointerId)) return;
      const delta = Math.round((event.clientX - drag.x) / pixelsPerMinute);
      const adjusted = Math.min(180, Math.max(1, drag.minutes + delta));
      if (adjusted === step.minutes) return;
      step.minutes = adjusted;
      minutesField.value = adjusted;
      updateCard(card, step, index);
      showTotals();
      onChange();
    });
    handle.addEventListener('lostpointercapture', () => { drag = null; });
  }

  function renderSteps(index = -1, reveal = false) {
    const scroll = timeline.scrollLeft;
    timeline.replaceChildren(...routine.steps.map((step, position) => {
      const card = document.createElement('div');
      card.className = 'step-card';
      card.innerHTML = '<button type="button" class="step-select"><span class="step-value"><strong></strong><small>分钟</small></span>' +
        '<span class="step-label"></span></button><span class="step-resize" title="拖动调整时长" aria-hidden="true"></span>';
      const button = card.querySelector('.step-select');
      button.addEventListener('click', () => selectStep(position));
      addResizeHandle(card.querySelector('.step-resize'), card, step, position);
      updateCard(card, step, position);
      return card;
    }));
    timeline.scrollLeft = scroll;
    for (const button of addButtons) button.disabled = routine.steps.length >= maxSteps;
    showTotals();
    selectStep(index, reveal);
  }

  function showActivity(id) {
    activity = workspace.activities.find((item) => item.id === id);
    routine = workspace.routines.find((item) => item.id === activity.routineId);
    activityName.value = activity.name;
    routineName.value = routine.name;
    refreshChoices();
    timeline.scrollLeft = 0;
    renderSteps();
  }

  function uniqueName(label, list) {
    let name = label;
    let number = 2;
    while (list.some((item) => item.name === name)) {
      const suffix = ' ' + number++;
      name = label.slice(0, 48 - suffix.length) + suffix;
    }
    return name;
  }

  function addRoutine(copy = false) {
    const draft = {
      id: crypto.randomUUID(),
      name: uniqueName(copy ? routine.name.slice(0, 44) + '（副本）' : '新流程', workspace.routines),
      steps: copy ? structuredClone(routine.steps) : [{ phase: 'focus', minutes: 25 }, { phase: 'shortBreak', minutes: 5 }],
      repeat: false,
    };
    workspace.routines.push(draft);
    activity.routineId = draft.id;
    showActivity(activity.id);
    routineName.focus();
    routineName.select();
  }

  function changeStep(offset) {
    const [step] = routine.steps.splice(selected, 1);
    const position = selected + offset;
    routine.steps.splice(position, 0, step);
    renderSteps(position, true);
    if (document.activeElement === document.body) phaseField.focus();
    onChange();
  }

  activityChoice.addEventListener('change', () => {
    if (activityChoice.value) {
      showActivity(activityChoice.value);
      return;
    }
    const id = crypto.randomUUID();
    workspace.activities.push({ id, name: uniqueName('新活动', workspace.activities), routineId: routine.id });
    showActivity(id);
    activityName.focus();
    activityName.select();
    onChange();
  });

  routineChoice.addEventListener('change', () => {
    if (routineChoice.value) {
      activity.routineId = routineChoice.value;
      showActivity(activity.id);
    } else {
      addRoutine();
    }
    onChange();
  });

  for (const [field, current] of [[activityName, () => activity], [routineName, () => routine]]) {
    field.addEventListener('input', () => {
      current().name = field.value.trim();
      onChange();
    });
    field.addEventListener('change', refreshChoices);
  }

  find('copy-routine').addEventListener('click', () => {
    addRoutine(true);
    onChange();
  });
  for (const button of addButtons) {
    button.addEventListener('click', () => {
      const phase = button.dataset.addStep;
      routine.steps.push({ phase, minutes: defaultMinutes[phase] });
      renderSteps(routine.steps.length - 1, true);
      onChange();
    });
  }

  phaseField.addEventListener('change', () => {
    const step = routine.steps[selected];
    step.phase = phaseField.value;
    updateCard(timeline.children[selected], step, selected);
    showTotals();
    onChange();
  });

  minutesField.addEventListener('input', () => {
    const step = routine.steps[selected];
    step.minutes = minutesField.valueAsNumber;
    updateCard(timeline.children[selected], step, selected);
    showTotals();
    onChange();
  });

  left.addEventListener('click', () => changeStep(-1));
  right.addEventListener('click', () => changeStep(1));
  remove.addEventListener('click', () => {
    routine.steps.splice(selected, 1);
    renderSteps(Math.min(selected, routine.steps.length - 1), true);
    if (remove.disabled) phaseField.focus();
    onChange();
  });

  return {
    load(next, limit, editingId = next.activityId) {
      workspace = next;
      maxSteps = limit;
      showActivity(next.activities.some(({ id }) => id === editingId) ? editingId : next.activityId);
    },
    get editingId() { return activity.id; },
  };
}
