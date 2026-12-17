const { contextBridge, ipcRenderer } = require('electron');

async function call(channel, ...args) {
  const response = await ipcRenderer.invoke(channel, ...args);
  if (!response.ok) throw new Error(response.message);
  return response.value;
}

contextBridge.exposeInMainWorld('pomodoro', {
  timer: () => call('timer:read'),
  control: (action, id) => call('timer:control', action, id),
  dismiss: (id) => call('timer:dismiss', id),
  windowMode: (mode) => call('window:mode', mode),
  minimizeWindow: () => call('window:minimize'),
  closeWindow: () => call('window:close'),
  resizeMiniNotice: (height) => call('window:mini-notice-height', height),
  setTheme: (theme, appearance, radius, autoHide) => call('window:theme', theme, appearance, radius, autoHide),
  setBellVolume: (volume) => call('ringtone:volume', volume),
  onCloseSettings: (listener) => {
    ipcRenderer.on('window:close-settings', () => listener());
  },
  pin: (enabled) => call('window:pin', enabled),
  onState: (listener) => {
    ipcRenderer.on('timer:state', (_event, value) => listener(value));
  },
  settings: () => call('settings:read'),
  saveSettings: (draft) => call('settings:save', draft),
  selectActivity: (id) => call('activities:select', id),
  statistics: () => call('statistics:read'),
  ringtone: (kind, builtIn) => call('ringtone:read', kind, builtIn),
  chooseRingtone: (kind) => call('ringtone:choose', kind),
  commitRingtone: (kind, token) => call('ringtone:commit', kind, token),
  discardRingtone: (kind, token) => call('ringtone:discard', kind, token),
  resetRingtone: (kind) => call('ringtone:reset', kind),
});
