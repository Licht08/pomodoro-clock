const api = window.pomodoro;
const initialStyle = new URLSearchParams(location.search);
const root = document.documentElement;
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function resolveAppearance(choice) {
  return choice === 'system' ? (systemDark.matches ? 'dark' : 'light') : choice;
}
root.dataset.theme = initialStyle.get('theme') ?? 'luna';
root.dataset.appearance = resolveAppearance(initialStyle.get('appearance') ?? 'light');
const find = (id) => document.getElementById(id);
const audio = find('bell-audio');
const bellVolumeInput = find('bell-volume');
const bellRows = [...document.querySelectorAll('.bell-row')];
const alarmBars = [...document.querySelectorAll('.alarm-bar')];
const clockActions = [...document.querySelectorAll('[data-clock-action]')];
const clockPins = [...document.querySelectorAll('[data-clock-pin]')];
const clockTimes = [...document.querySelectorAll('[data-clock-time]')];
const clockProgress = [...document.querySelectorAll('[data-clock-progress]')];
const clockErrors = [...document.querySelectorAll('[data-clock-error]')];
const phaseBadges = [...document.querySelectorAll('[data-phase-label]')];
const skipButtons = [...document.querySelectorAll('[data-skip-rest]')];
const resetButtons = [...document.querySelectorAll('[data-reset-time]')];
const navButtons = [...document.querySelectorAll('[data-panel]')];
const themeChoice = find('theme-choice');
const appearanceChoices = [...document.querySelectorAll('input[name="appearance"]')];
const cornerRadius = find('corner-radius');
const autoHideActions = find('auto-hide-actions');
const activityChoice = find('activity-choice');
const clockView = find('mini-view');
const settingsView = find('settings-view');
const compactView = find('compact-view');
const compactTime = find('compact-time');
const compactAction = compactView.querySelector('[data-clock-action]');
const compactActivity = find('compact-activity');
const compactStatus = find('compact-status');
const clockLayout = find('clock-layout');
const clockNotice = clockView.querySelector('.clock-notice');
const clockArtwork = createClockArtwork();
let transitionMode = null;
let state;
let activityOptions = '';
let ringtoneNames = {};
let audioVersion = 0;
let audioUrl;
let playback;
let timerBusy = false;
let settingsBusy = false;
let activityBusy = false;
let windowBusy = false;
let pendingStyleChanges = 0;
let panel = 'plans';
let settingsDraft;
let savedDraft;
let maxSteps;
let statsRequest = 0;
const editor = createRoutineEditor(updateSaveControls);

function formatTime(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const pad = (value) => String(value).padStart(2, '0');
  return pad(minutes) + ':' + pad(seconds % 60);
}

function message(element, text, isError = false) {
  if (element.textContent !== text) element.textContent = text;
  element.classList.toggle('danger', isError);
  element.hidden = !text;
}

function settingsMessage(text, isError = false) {
  message(find('settings-message'), text, isError);
}

function clockMessage(text, isError = false) {
  for (const element of clockErrors) message(element, text, isError);
}

function activeMessage(text, isError = false) {
  if (state?.windowMode === 'settings') settingsMessage(text, isError);
  else clockMessage(text, isError);
}

function renderActivityChoice() {
  const options = JSON.stringify(state.activities);
  if (options !== activityOptions) {
    setNamedOptions(activityChoice, state.activities.map(({ id, name }) => new Option(name, id)));
    activityOptions = options;
  }
  activityChoice.value = state.activityId;
  activityChoice.disabled = activityBusy;
  const current = state.activity?.name;
  activityChoice.title = state.pendingPreset ? '当前计时：' + current : current;
  const notice = find('pending-plan');
  message(notice, state.windowMode === 'mini' && state.pendingPreset && !state.alert ? '当前流程结束后应用更改。' : '');
}

function renderCompactClock(phase, time, action, alertText) {
  const activity = state.activity?.name ?? '';
  const status = state.status === 'paused' ? phase + ' · 暂停' : alertText ? '到点 · ' + phase : phase;
  compactView.dataset.status = state.status;
  compactView.dataset.alert = String(Boolean(alertText));
  const shortAction = state.status === 'ready' ? '开始' : action;
  if (compactAction.textContent !== shortAction) compactAction.textContent = shortAction;
  if (compactActivity.textContent !== activity) {
    compactActivity.textContent = activity;
    compactTime.title = activity ? activity + ' · 点击展开计时面板' : '点击展开计时面板';
  }
  if (compactStatus.textContent !== status) compactStatus.textContent = status;
  const accessibleStatus = { ready: phase + '待开始', running: phase + '中', paused: phase + '已暂停' }[state.status];
  compactTime.setAttribute('aria-label', [activity, time, alertText, accessibleStatus, '展开计时面板'].filter(Boolean).join('，'));
}

function describeAlert(alert) {
  const prefix = alert.afterSleep ? '唤醒提醒 · ' : '';
  return prefix + (alert.completedRoutine ? '本轮流程已完成' : phaseLabels[alert.previous] + '结束');
}

function updatePreviewButtons() {
  for (const row of bellRows) {
    const button = row.querySelector('.bell-preview');
    const active = playback?.source === 'preview' && playback.kind === row.dataset.kind;
    const label = row.dataset.kind === 'classEnd' ? '下课铃' : '上课铃';
    button.textContent = active ? '停止' : '试听';
    button.setAttribute('aria-label', (active ? '停止试听' : '试听') + label);
  }
}

function stopAudio() {
  audioVersion += 1;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null;
  playback = null;
  updatePreviewButtons();
}

function applyBellVolume(volume) {
  audio.volume = volume / 100;
  const percent = `${volume}%`;
  find('bell-volume-value').value = percent;
  bellVolumeInput.setAttribute('aria-valuetext', percent);
}

async function playBell(kind, source) {
  stopAudio();
  const requested = audioVersion;
  playback = { kind, source };
  updatePreviewButtons();

  async function play(track) {
    if (requested !== audioVersion) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(new Blob([track.bytes], { type: track.type }));
    audio.src = audioUrl;
    await audio.play();
  }

  try {
    const track = await api.ringtone(kind, false);
    try {
      await play(track);
    } catch (error) {
      if (requested !== audioVersion) return;
      if (!track.name) throw error;
      await play(await api.ringtone(kind, true));
      if (requested === audioVersion) {
        const text = '自定义铃声无法播放，已改用内置铃声。';
        if (state?.windowMode === 'settings') settingsMessage(text, true);
        else clockMessage(text, true);
      }
    }
  } catch {
    if (requested !== audioVersion) return;
    stopAudio();
    const text = '铃声无法播放，请检查 Windows 音频输出。';
    if (state?.windowMode === 'settings') settingsMessage(text, true);
    else clockMessage(text, true);
  }
}


function previewRadius() {
  root.style.setProperty('--window-radius', cornerRadius.value + 'px');
  const fraction = (cornerRadius.valueAsNumber - cornerRadius.min) / (cornerRadius.max - cornerRadius.min);
  cornerRadius.style.setProperty('--fill', fraction * 100 + '%');
  find('radius-value').value = cornerRadius.value + ' px';
}

function render(next) {
  if (state && next.version < state.version) return;
  if (!state) {
    bellVolumeInput.value = next.bellVolume;
    applyBellVolume(next.bellVolume);
    bellVolumeInput.disabled = false;
    themeChoice.disabled = false;
    cornerRadius.disabled = false;
    autoHideActions.disabled = false;
    for (const choice of appearanceChoices) choice.disabled = false;
  }
  const previousAlert = state?.alert;
  const previousMode = root.dataset.view;
  state = next;
  const mode = transitionMode ?? state.windowMode;
  const label = phaseLabels[state.phase];
  const time = formatTime(state.remaining);
  const running = state.status === 'running';
  const action = { ready: '开始' + label, running: '暂停', paused: '继续' }[state.status];
  const alertText = state.alert ? describeAlert(state.alert) : '';
  root.dataset.phase = state.phase;
  root.dataset.theme = state.theme;
  root.dataset.appearance = resolveAppearance(state.appearance);
  root.dataset.view = mode;
  root.toggleAttribute('data-auto-hide', state.autoHideActions);
  if (!pendingStyleChanges) {
    autoHideActions.checked = state.autoHideActions;
    if (!cornerRadius.matches(':active')) {
      cornerRadius.value = state.cornerRadius;
      previewRadius();
    }
    if (themeChoice.value !== state.theme) themeChoice.value = state.theme;
    for (const choice of appearanceChoices) {
      choice.checked = choice.value === state.appearance;
    }
  }
  const isCompact = mode === 'compact';
  clockView.hidden = mode !== 'mini';
  settingsView.hidden = mode !== 'settings';
  compactView.hidden = !isCompact;
  if (isCompact) renderCompactClock(label, time, action, alertText);
  for (const badge of phaseBadges) badge.textContent = label;
  const stepCount = find('step-count');
  stepCount.textContent = state.routine ? state.routine.step + ' / ' + state.routine.total : '';
  stepCount.title = state.routine ? state.routine.name + ' · 第 ' + state.routine.step + ' 段' : '';
  find('mini-status').textContent = state.status === 'paused' ? '已暂停' : '';
  const pinAction = state.miniPinned ? '取消置顶并解锁位置' : '置顶并固定位置';
  for (const button of clockPins) {
    button.setAttribute('aria-pressed', String(state.miniPinned));
    button.setAttribute('aria-label', pinAction);
    button.title = pinAction;
  }
  // Reserve the hundreds place for the entire interval, including after 100:00.
  const longInterval = state.duration >= 100 * 60_000;
  const [minutes, seconds] = time.split(':');
  for (const clock of clockTimes) {
    if (clock.firstChild.data !== minutes) clock.firstChild.data = minutes;
    if (clock.lastChild.data !== seconds) clock.lastChild.data = seconds;
    clock.classList.toggle('long-time', longInterval);
    clock.classList.toggle('reserve-hundreds', longInterval && minutes.length === 2);
  }
  const remainingPercent = state.remaining / state.duration * 100 + '%';
  for (const progress of clockProgress) progress.style.setProperty('--progress', remainingPercent);
  for (const button of clockActions) {
    button.title = action;
    button.setAttribute('aria-label', action);
    button.classList.toggle('is-running', running);
    button.disabled = timerBusy;
  }
  for (const button of skipButtons) {
    const isFocus = state.phase === 'focus';
    button.disabled = timerBusy || isFocus;
    button.title = isFocus ? '休息时可跳过' : '跳过休息';
  }
  const resetLabel = state.pendingPreset ? '重置并应用已保存流程' : '重置当前计时';
  for (const button of resetButtons) {
    button.disabled = timerBusy || state.status === 'ready' && !state.pendingPreset;
    button.title = resetLabel;
    button.setAttribute('aria-label', resetLabel);
  }
  find('timer-reset').disabled = timerBusy || state.status === 'ready' && !state.alert && !state.routine?.started;
  renderActivityChoice();

  if (state.alert) {
    for (const bar of alarmBars) {
      bar.hidden = false;
      const status = bar.querySelector('.alarm-text');
      if (status.textContent !== alertText) status.textContent = alertText;
    }
    if (previousAlert?.id !== state.alert.id) {
      clockMessage('');
      void playBell(state.alert.previous === 'focus' ? 'classEnd' : 'classStart', 'alarm');
      if (state.windowMode === 'settings' && panel === 'stats') void loadStatistics();
    }
  } else if (previousAlert) {
    for (const bar of alarmBars) bar.hidden = true;
    if (playback?.source === 'alarm') stopAudio();
  }
  clockArtwork.update(state, panel, mode, root.dataset.appearance);
  if (previousMode !== mode) resizeClockNotice();
}

async function alterTimer(action) {
  if (!state || timerBusy) return;
  const focused = compactView.contains(document.activeElement) ? document.activeElement : null;
  timerBusy = true;
  render(state);
  activeMessage('');
  try {
    render(await api.control(action, state.sequence));
    if (action === 'reset') settingsMessage('已回到所选活动的第一段。');
  } catch (error) {
    activeMessage(error.message, true);
  } finally {
    timerBusy = false;
    render(state);
    if (focused && state.windowMode === 'compact' && document.activeElement === document.body) {
      (focused.disabled ? compactAction : focused).focus();
    }
  }
}

async function chooseActivity(id) {
  if (!state || id === state.activityId || activityBusy) return;
  activityBusy = true;
  activityChoice.disabled = true;
  clockMessage('');
  try {
    render(await api.selectActivity(id));
  } catch (error) {
    clockMessage(error.message, true);
  } finally {
    activityBusy = false;
    render(state);
  }
}

function renderRingtoneNames() {
  for (const row of bellRows) {
    const name = ringtoneNames[row.dataset.kind];
    const filename = row.querySelector('.bell-file');
    filename.textContent = name ?? '内置铃声';
    filename.title = name ?? '';
    row.querySelector('.bell-reset').disabled = !name || settingsBusy;
    row.querySelector('.bell-choose').disabled = settingsBusy;
  }
  updateSaveControls();
}

function hasChanges() {
  return settingsDraft && JSON.stringify(settingsDraft) !== JSON.stringify(savedDraft);
}

function updateSaveControls() {
  const dirty = hasChanges();
  find('settings-save-controls').hidden = panel !== 'plans' && !dirty;
  find('discard-settings').disabled = settingsBusy || !dirty;
  find('save-settings').disabled = settingsBusy || !dirty;
}

function loadDraft(editingId) {
  settingsDraft = structuredClone(savedDraft);
  find('auto-start').checked = settingsDraft.mode === 'auto';
  find('day-start').value = settingsDraft.workspace.dayStart;
  editor.load(settingsDraft.workspace, maxSteps, editingId);
  updateSaveControls();
}

function showPanel(next) {
  panel = next;
  settingsMessage('');
  for (const button of navButtons) {
    const active = next === button.dataset.panel;
    button.setAttribute('aria-current', String(active));
    find('panel-' + button.dataset.panel).hidden = !active;
    if (active) find('settings-title').textContent = button.textContent;
  }
  if (next !== 'sounds' && playback?.source === 'preview') stopAudio();
  if (next === 'stats') void loadStatistics();
  clockArtwork.update(state, panel, root.dataset.view, root.dataset.appearance);
  updateSaveControls();
}

async function openSettings() {
  if (!state || windowBusy) return;
  windowBusy = true;
  clockMessage('');
  try {
    const data = await api.settings();
    savedDraft = { workspace: data.workspace, mode: data.mode };
    maxSteps = data.maxSteps;
    ringtoneNames = data.ringtones;
    loadDraft();
    renderRingtoneNames();
    showPanel('plans');
    if (state.windowMode !== 'settings') render(await api.windowMode('settings'));
    find('settings-title').focus();
  } catch (error) {
    activeMessage(error.message, true);
  } finally {
    windowBusy = false;
  }
}

async function leaveSettings() {
  if (state?.windowMode !== 'settings' || windowBusy || settingsBusy) return;
  windowBusy = true;
  try {
    if (hasChanges() && !window.confirm('放弃尚未保存的更改？')) return;
    render(await api.windowMode('clock'));
    if (playback?.source === 'preview') stopAudio();
    (state.windowMode === 'compact' ? compactTime : clockLayout).focus();
  } catch (error) {
    settingsMessage(error.message, true);
  } finally {
    windowBusy = false;
  }
}

async function toggleClockLayout() {
  if (!state || state.windowMode === 'settings' || windowBusy) return;
  windowBusy = true;
  try {
    const target = state.windowMode === 'compact' ? 'mini' : 'compact';
    if (!document.startViewTransition || reducedMotion.matches || document.hidden) {
      render(await api.windowMode(target));
    } else {
      await animateClockLayout(target);
    }
    (target === 'compact' ? compactTime : clockLayout).focus();
  } catch (error) {
    clockMessage(error.message, true);
  } finally {
    transitionMode = null;
    root.removeAttribute('data-resizing');
    root.style.removeProperty('--compact-right');
    root.style.removeProperty('--compact-top');
    render(state);
    windowBusy = false;
  }
}

// Animate both layouts inside one stable transparent viewport. Resize the
// native window only before expanding or after the last frame of collapse.
async function animateClockLayout(target) {
  const expanding = target === 'mini';
  transitionMode = state.windowMode;
  root.toggleAttribute('data-resizing', true);
  if (expanding) {
    const right = window.screenX + innerWidth;
    const top = window.screenY;
    render(await api.windowMode(target));
    if (innerWidth < 280) {
      await new Promise(resolve => {
        const done = () => {
          clearTimeout(timeout);
          window.removeEventListener('resize', done);
          resolve();
        };
        const timeout = setTimeout(done, 150);
        window.addEventListener('resize', done);
      });
    }
    // The work area may have pushed the larger window up or to the right.
    root.style.setProperty('--compact-right', Math.max(0, window.screenX + innerWidth - right) + 'px');
    root.style.setProperty('--compact-top', Math.max(0, top - window.screenY) + 'px');
  }
  const transition = document.startViewTransition(() => {
    transitionMode = target;
    render(state);
  });
  await transition.finished;
  if (!expanding) render(await api.windowMode(target));
}

async function toggleClockPin() {
  if (!state || state.windowMode === 'settings' || windowBusy) return;
  windowBusy = true;
  clockMessage('');
  try {
    render(await api.pin(!state.miniPinned));
  } catch (error) {
    clockMessage(error.message, true);
  } finally {
    windowBusy = false;
  }
}

async function chooseTheme() {
  const theme = themeChoice.value;
  const appearance = appearanceChoices.find(choice => choice.checked)?.value;
  if (!state) return;
  pendingStyleChanges += 1;
  settingsMessage('');
  try {
    render(await api.setTheme(theme, appearance, cornerRadius.valueAsNumber, autoHideActions.checked));
  } catch (error) {
    settingsMessage(error.message, true);
  } finally {
    pendingStyleChanges -= 1;
    render(state);
  }
}

async function saveSettings() {
  if (settingsBusy || !hasChanges()) return;
  settingsBusy = true;
  renderRingtoneNames();
  const committing = structuredClone(settingsDraft);
  try {
    render(await api.saveSettings(committing));
    savedDraft = committing;
    settingsMessage(state.pendingPreset ? '已保存，当前流程结束后应用更改。' : '已保存。');
    if (panel === 'stats') void loadStatistics();
  } catch (error) {
    settingsMessage(error.message, true);
  } finally {
    settingsBusy = false;
    renderRingtoneNames();
  }
}

function showTotal(id, total) {
  find(id + '-duration').textContent = formatDuration(total.minutes);
  find(id + '-count').textContent = total.count + ' 次专注';
}

async function loadStatistics() {
  const request = ++statsRequest;
  try {
    const stats = await api.statistics();
    if (request !== statsRequest || panel !== 'stats') return;
    find('stats-cutoff').textContent = '每天从 ' + stats.dayStart + ' 开始，按专注结束时间归类。';
    showTotal('today', stats.today);
    showTotal('week', stats.week);
    const maxMinutes = Math.max(1, ...stats.days.map(({ minutes }) => minutes));
    find('stats-days').replaceChildren(...stats.days.map((day) => {
      const item = document.createElement('div');
      item.className = 'stats-day';
      item.title = day.label + ' · ' + formatDuration(day.minutes) + ' · ' + day.count + ' 次';
      const track = document.createElement('span');
      track.className = 'bar-track';
      const bar = document.createElement('span');
      bar.className = 'bar-fill';
      bar.style.setProperty('--bar-height', day.minutes / maxMinutes * 100 + '%');
      track.append(bar);
      const value = document.createElement('span');
      value.textContent = day.minutes + ' 分';
      const label = document.createElement('span');
      label.textContent = day.label;
      item.append(value, track, label);
      return item;
    }));
    find('stats-activities').replaceChildren(...stats.activities.map((activity) => {
      const row = document.createElement('tr');
      for (const [index, text] of [activity.name, formatDuration(activity.today.minutes) + ' · ' + activity.today.count + ' 次',
        formatDuration(activity.week.minutes) + ' · ' + activity.week.count + ' 次'].entries()) {
        const cell = document.createElement(index ? 'td' : 'th');
        cell.textContent = text;
        row.append(cell);
      }
      return row;
    }));
    find('stats-empty').hidden = Boolean(stats.activities.length);
    find('stats-table').hidden = !stats.activities.length;
    message(find('stats-warning'), stats.storageWarning ? '部分专注记录未能读写，请检查本地数据目录。' : '', true);
  } catch (error) {
    if (request === statsRequest) message(find('stats-warning'), error.message, true);
  }
}

async function verifyAudio(bytes) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(Uint8Array.from(bytes).buffer);
    if (decoded.duration <= 0) throw new Error();
  } catch {
    throw new Error('无法读取这个音频，请换一个 MP3 或 WAV 文件。');
  } finally {
    await context.close();
  }
}

async function changeRingtone(kind, reset) {
  if (settingsBusy) return;
  settingsBusy = true;
  renderRingtoneNames();
  settingsMessage('');
  let selected;
  try {
    if (reset) {
      ringtoneNames = await api.resetRingtone(kind);
      settingsMessage('已恢复内置铃声。');
    } else {
      selected = await api.chooseRingtone(kind);
      if (!selected) return;
      await verifyAudio(selected.bytes);
      ringtoneNames = await api.commitRingtone(kind, selected.token);
      selected = null;
      settingsMessage('铃声已保存。');
    }
    if (playback?.source === 'preview') stopAudio();
  } catch (error) {
    settingsMessage(error.message, true);
  } finally {
    if (selected) await api.discardRingtone(kind, selected.token).catch(() => {});
    settingsBusy = false;
    renderRingtoneNames();
  }
}


audio.addEventListener('ended', stopAudio);
bellVolumeInput.addEventListener('input', () => applyBellVolume(bellVolumeInput.valueAsNumber));
bellVolumeInput.addEventListener('change', () => {
  settingsMessage('');
  api.setBellVolume(bellVolumeInput.valueAsNumber).catch((error) => settingsMessage(error.message, true));
});
for (const button of clockActions) {
  button.addEventListener('click', () => alterTimer(state?.status === 'running' ? 'pause' : 'start'));
}
for (const button of skipButtons) button.addEventListener('click', () => alterTimer('skip-rest'));
for (const button of resetButtons) button.addEventListener('click', () => alterTimer('reset-time'));
for (const button of navButtons) button.addEventListener('click', () => showPanel(button.dataset.panel));
themeChoice.addEventListener('change', chooseTheme);
for (const choice of appearanceChoices) choice.addEventListener('change', chooseTheme);
cornerRadius.addEventListener('input', previewRadius);
cornerRadius.addEventListener('change', chooseTheme);
autoHideActions.addEventListener('change', chooseTheme);
systemDark.addEventListener('change', () => {
  if (state?.appearance === 'system') render(state);
});
activityChoice.addEventListener('change', () => chooseActivity(activityChoice.value));
find('timer-reset').addEventListener('click', () => alterTimer('reset'));
for (const button of clockPins) button.addEventListener('click', toggleClockPin);
clockLayout.addEventListener('click', toggleClockLayout);
compactTime.addEventListener('click', toggleClockLayout);
find('minimize-window').addEventListener('click', () => {
  api.minimizeWindow().catch((error) => activeMessage(error.message, true));
});
find('close-window').addEventListener('click', () => {
  api.closeWindow().catch((error) => activeMessage(error.message, true));
});
find('open-settings').addEventListener('click', openSettings);
find('save-settings').addEventListener('click', saveSettings);
find('discard-settings').addEventListener('click', () => {
  loadDraft(editor.editingId);
  settingsMessage('');
});
find('auto-start').addEventListener('change', (event) => {
  settingsDraft.mode = event.target.checked ? 'auto' : 'manual';
  updateSaveControls();
});
find('day-start').addEventListener('input', (event) => {
  settingsDraft.workspace.dayStart = event.target.value;
  updateSaveControls();
});

for (const bar of alarmBars) {
  bar.querySelector('.dismiss-alarm').addEventListener('click', async () => {
    if (playback?.source === 'alarm') stopAudio();
    try {
      render(await api.dismiss(state?.alert?.id));
    } catch (error) {
      activeMessage(error.message, true);
    }
  });
}

for (const row of bellRows) {
  const { kind } = row.dataset;
  row.querySelector('.bell-choose').addEventListener('click', () => changeRingtone(kind, false));
  row.querySelector('.bell-reset').addEventListener('click', () => changeRingtone(kind, true));
  row.querySelector('.bell-preview').addEventListener('click', () => {
    settingsMessage('');
    if (playback?.source === 'preview' && playback.kind === kind) stopAudio();
    else void playBell(kind, 'preview');
  });
}

setInterval(() => {
  if (state?.windowMode === 'settings' && panel === 'stats') void loadStatistics();
}, 60_000);
function resizeClockNotice() {
  if (state?.windowMode !== 'mini' || root.dataset.view !== 'mini') return;
  api.resizeMiniNotice(clockNotice.offsetHeight)
    .catch((error) => console.error('Clock notice resize:', error));
}
new ResizeObserver(resizeClockNotice).observe(clockNotice);
api.onState(render);
api.onCloseSettings(leaveSettings);
api.timer().then((next) => {
  render(next);
  if (state.windowMode === 'settings') return openSettings();
}).catch((error) => activeMessage(error.message, true));
