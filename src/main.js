const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, powerMonitor, screen } = require('electron');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PomodoroTimer } = require('./timer');
const { summarizeFocus } = require('./focus-history');
const { MAX_STEPS } = require('./routines');
const {
  Preferences, MAX_AUDIO_BYTES, AUDIO_TYPES, timerSettings, validTheme, validAppearance, validBellVolume, withWorkspace,
} = require('./preferences');

const assets = path.join(__dirname, '..', 'assets');
const icon = path.join(assets, 'tomato.ico');
const phaseNames = { focus: '专注', shortBreak: '短休', longBreak: '长休' };
const pendingImports = new Map();
const windowSizes = {
  compact: { width: 236, height: 104 },
  mini: { width: 320, height: 256 },
  settings: { width: 820, height: 540 },
};
const savedBounds = {};
let preferences;
let settings;
let timer;
let window;
let tray;
let alert;
let refreshInterval;
let temporaryTop;
let lastView;
let snapshotVersion = 0;
let quitting = false;
let windowMode = 'settings';
let clockMode = 'mini';
let miniNoticeHeight = 0;
let focusHistory = [];
let historyReadError = false;
let historyUnsaved = false;
let retryHistoryAt = 0;

const profile = app.commandLine.getSwitchValue('user-data-dir');
if (profile) {
  const profilePath = path.resolve(profile);
  fs.mkdirSync(profilePath, { recursive: true });
  app.setPath('userData', profilePath);
}

function snapshot() {
  return {
    ...timer.snapshot(), version: ++snapshotVersion, alert, windowMode, miniPinned: settings.miniPinned, theme: settings.theme,
    appearance: settings.appearance, bellVolume: settings.bellVolume,
    cornerRadius: settings.cornerRadius, autoHideActions: settings.autoHideActions,
    activityId: settings.workspace.activityId,
    activities: settings.workspace.activities.map(({ id, name }) => ({ id, name })),
  };
}

function publish(force = false, allowHidden = false) {
  if (!window.isVisible() && !allowHidden) return;
  const state = snapshot();
  const view = `${state.sequence}/${state.status}/${Math.ceil(state.remaining / 1000)}`;
  if (force || view !== lastView) {
    lastView = view;
    window.webContents.send('timer:state', state);
  }
}

function showWindow(raise = false) {
  if (window.isMinimized()) window.restore();
  window.show();
  if (raise) {
    window.setAlwaysOnTop(true);
    window.moveTop();
    clearTimeout(temporaryTop);
    temporaryTop = setTimeout(() => window.setAlwaysOnTop(false), 2500);
  }
  window.focus();
  if (raise && !window.isFocused()) window.flashFrame(true);
  publish(true);
}

function fitBounds(bounds, area) {
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  return {
    x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)),
    width,
    height,
  };
}

function applyClockPin() {
  const pinned = windowMode !== 'settings' && settings.miniPinned;
  window.setMovable(!pinned);
  window.setAlwaysOnTop(pinned);
}

function setWindowMode(next) {
  if (!Object.hasOwn(windowSizes, next) || next === windowMode) return snapshot();
  clearTimeout(temporaryTop);
  const current = window.getBounds();
  savedBounds[windowMode] = current;
  const area = screen.getDisplayMatching(current).workArea;
  const isSettings = next === 'settings';
  const size = windowSizes[next];
  let bounds;
  if (isSettings) {
    bounds = savedBounds.settings ?? {
      x: current.x + Math.round((current.width - size.width) / 2),
      y: current.y + Math.round((current.height - size.height) / 2),
      ...size,
    };
  } else {
    const position = windowMode === 'settings'
      ? savedBounds[next] ?? { x: area.x + area.width - size.width - 18, y: area.y + 18 }
      : { x: current.x + current.width - size.width, y: current.y };
    bounds = { ...position, ...size, height: size.height + (next === 'mini' ? miniNoticeHeight : 0) };
    clockMode = next;
  }
  window.setResizable(true);
  window.setMinimumSize(1, 1);
  const fitted = fitBounds(bounds, area);
  window.setBounds(fitted);
  if (isSettings) window.setMinimumSize(Math.min(656, area.width), Math.min(460, area.height));
  else window.setResizable(false);
  windowMode = next;
  applyClockPin();
  publish(true);
  return snapshot();
}

function syncTray() {
  const { phase, status } = timer.snapshot();
  const action = status === 'running' ? 'pause' : 'start';
  const label = { running: '暂停', paused: '继续', ready: '开始' }[status];
  tray.setToolTip(`番茄钟 · ${phaseNames[phase]} · ${{ running: '计时中', paused: '已暂停', ready: '待开始' }[status]}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开番茄钟', click: () => showWindow() },
    { label: `${label}${phaseNames[phase]}`, click: () => control(action, timer.sequence) },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]));
}

function finishPhase(completion) {
  if (!completion) return;
  if (completion.focus) {
    focusHistory.push(completion.focus);
    historyUnsaved = true;
    flushHistory();
  }
  alert = completion;
  syncTray();
  if (windowMode !== 'settings') {
    if (!window.isVisible() && !window.isMinimized()) window.showInactive();
    if (!window.isFocused()) window.flashFrame(true);
    publish(true, true);
    return;
  }
  showWindow(true);
}

function flushHistory() {
  if (!historyUnsaved || historyReadError || Date.now() < retryHistoryAt) return;
  try {
    preferences.saveFocusHistory(focusHistory);
    historyUnsaved = false;
  } catch (error) {
    console.error('focus:save', error.code ?? error.message);
    retryHistoryAt = Date.now() + 5_000;
  }
}

function refresh() {
  finishPhase(timer.advance());
  flushHistory();
  publish();
}

function control(action, sequence) {
  refresh();
  if (sequence !== timer.sequence && action !== 'reset') return snapshot();
  if (action === 'start' && timer.status !== 'running') {
    alert = null;
    timer.start();
  } else if (action === 'pause' && timer.status === 'running') {
    timer.pause();
  } else if (action === 'reset') {
    alert = null;
    timer.restart();
  } else if (action === 'reset-time' && (timer.status !== 'ready' || timer.snapshot().pendingPreset)) {
    alert = null;
    timer.resetCurrentOrApplyPending();
    window.flashFrame(false);
  } else if (action === 'skip-rest' && timer.skipRest()) {
    alert = null;
    window.flashFrame(false);
  }
  syncTray();
  publish(true);
  return snapshot();
}

function handle(channel, listener) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      return { ok: false, message: '请求来自未知窗口。' };
    }
    try {
      return { ok: true, value: await listener(...args) };
    } catch (error) {
      if (error.code) console.error(channel, error.code);
      return { ok: false, message: error.code ? '操作失败，请检查文件或目录权限后再试。' : error.message };
    }
  });
}

function updateTimerSettings(patch) {
  refresh();
  const sequence = timer.sequence;
  settings = preferences.save({ ...settings, ...patch });
  timer.setSettings(timerSettings(settings));
  if (timer.sequence !== sequence) {
    alert = null;
    window.flashFrame(false);
  }
  syncTray();
  publish(true);
  return snapshot();
}

function registerHandlers() {
  handle('timer:read', snapshot);
  handle('timer:control', control);
  handle('timer:dismiss', (id) => {
    if (alert?.id === id) alert = null;
    window.flashFrame(false);
    publish(true);
    return snapshot();
  });
  handle('window:mode', (mode) => setWindowMode(mode === 'clock' ? clockMode : mode));
  handle('window:minimize', () => window.minimize());
  handle('window:close', () => window.close());
  handle('window:mini-notice-height', (height) => {
    if (windowMode !== 'mini' || !Number.isSafeInteger(height) || height < 0 || height === miniNoticeHeight) return;
    miniNoticeHeight = height;
    const current = window.getBounds();
    const area = screen.getDisplayMatching(current).workArea;
    const next = fitBounds({ ...current, height: windowSizes.mini.height + height }, area);
    if (current.height !== next.height || current.y !== next.y) window.setBounds(next);
  });
  handle('window:theme', (theme, appearance = settings.appearance,
    cornerRadius = settings.cornerRadius, autoHideActions = settings.autoHideActions) => {
    if (!validTheme(theme)) throw new Error('请选择有效的主题。');
    if (!validAppearance(appearance)) throw new Error('请选择浅色、深色或跟随系统。');
    if (theme === settings.theme && appearance === settings.appearance
      && cornerRadius === settings.cornerRadius && autoHideActions === settings.autoHideActions) return snapshot();
    settings = preferences.save({ ...settings, theme, appearance, cornerRadius, autoHideActions });
    publish(true);
    return snapshot();
  });
  handle('window:pin', (enabled) => {
    if (windowMode === 'settings' || typeof enabled !== 'boolean') return snapshot();
    settings = preferences.save({ ...settings, miniPinned: enabled });
    applyClockPin();
    publish(true);
    return snapshot();
  });
  handle('settings:read', () => ({
    workspace: settings.workspace, mode: settings.mode, maxSteps: MAX_STEPS, ringtones: preferences.ringtoneNames(),
  }));
  handle('settings:save', ({ workspace, mode }) => {
    if (!workspace) throw new Error('计时流程设置不能为空。');
    return updateTimerSettings({ workspace, mode });
  });
  handle('activities:select', (activityId) => {
    if (!settings.workspace.activities.some(({ id }) => id === activityId)) throw new Error('找不到指定的活动。');
    return updateTimerSettings({ workspace: { ...settings.workspace, activityId } });
  });
  handle('statistics:read', () => ({
    ...summarizeFocus(focusHistory, settings.workspace), dayStart: settings.workspace.dayStart,
    storageWarning: historyReadError || historyUnsaved,
  }));
  handle('ringtone:volume', (volume) => {
    if (!validBellVolume(volume)) throw new Error('铃声音量必须在 0% 到 100% 之间。');
    if (volume !== settings.bellVolume) settings = preferences.save({ ...settings, bellVolume: volume });
  });
  handle('ringtone:read', (kind, builtIn) => preferences.readRingtone(kind, builtIn === true));
  handle('ringtone:choose', async (kind) => {
    preferences.audioPath(kind);
    pendingImports.delete(kind);
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: '选择铃声音频',
      filters: [{ name: '铃声（MP3 / WAV）', extensions: ['mp3', 'wav'] }],
      properties: ['openFile'],
    });
    if (canceled) return null;
    const selected = filePaths[0];
    const type = AUDIO_TYPES[path.extname(selected).toLowerCase()];
    if (!type) throw new Error('请选择 MP3 或 WAV 音频。');
    const stat = await fs.promises.stat(selected);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_AUDIO_BYTES) {
      throw new Error('请选择不超过 20 MB 的有效音频。');
    }
    const bytes = await fs.promises.readFile(selected);
    if (bytes.length === 0 || bytes.length > MAX_AUDIO_BYTES) throw new Error('音频大小超出范围。');
    const token = randomUUID();
    const name = path.basename(selected);
    pendingImports.set(kind, { token, name, type, bytes });
    return { token, bytes };
  });
  handle('ringtone:commit', (kind, token) => {
    const candidate = pendingImports.get(kind);
    if (!candidate || candidate.token !== token) throw new Error('请重新选择铃声。');
    pendingImports.delete(kind);
    preferences.storeRingtone(kind, candidate);
    return preferences.ringtoneNames();
  });
  handle('ringtone:discard', (kind, token) => {
    if (pendingImports.get(kind)?.token === token) pendingImports.delete(kind);
  });
  handle('ringtone:reset', (kind) => {
    pendingImports.delete(kind);
    preferences.resetRingtone(kind);
    return preferences.ringtoneNames();
  });
}

function initialize() {
  preferences = new Preferences(app.getPath('userData'), assets);
  settings = withWorkspace(preferences.load());
  try {
    focusHistory = preferences.loadFocusHistory();
  } catch (error) {
    historyReadError = true;
    console.error('focus:read', error.code ?? error.message);
  }
  timer = new PomodoroTimer(timerSettings(settings));
  const area = screen.getPrimaryDisplay().workArea;
  window = new BrowserWindow({
    title: '番茄钟',
    icon,
    width: Math.min(windowSizes.settings.width, area.width),
    height: Math.min(windowSizes.settings.height, area.height),
    minWidth: Math.min(656, area.width),
    minHeight: Math.min(460, area.height),
    maximizable: false,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#00000000',
    frame: false,
    thickFrame: false,
    transparent: true,
    roundedCorners: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), autoplayPolicy: 'no-user-gesture-required' },
  });
  window.removeMenu();
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  window.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    if (windowMode === 'settings') window.webContents.send('window:close-settings');
    else setImmediate(() => app.quit());
  });
  window.on('focus', () => window.flashFrame(false));
  window.once('ready-to-show', () => showWindow());
  window.webContents.on('did-finish-load', () => publish(true));
  tray = new Tray(icon);
  tray.on('click', () => showWindow());
  syncTray();
  registerHandlers();
  powerMonitor.on('suspend', () => timer.suspend());
  powerMonitor.on('resume', () => {
    finishPhase(timer.resume());
    publish(true);
  });
  refreshInterval = setInterval(refresh, 250);
  return window.loadFile(path.join(__dirname, 'index.html'), { query: { theme: settings.theme, appearance: settings.appearance } });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window) showWindow();
  });
  app.on('before-quit', () => {
    quitting = true;
    clearInterval(refreshInterval);
    clearTimeout(temporaryTop);
  });
  app.whenReady().then(initialize).catch((error) => {
    console.error(error);
    dialog.showErrorBox('番茄钟无法启动', '请确认应用和当前用户的设置目录可以访问。');
    app.quit();
  });
}
