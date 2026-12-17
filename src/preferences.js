const fs = require('node:fs');
const path = require('node:path');
const { MIN_MINUTES, MAX_MINUTES, validMinutes, readSavedRoutines } = require('./routines');
const { readWorkspace, migrateWorkspace } = require('./study-plans');

const PRESETS = Object.freeze({
  standard: Object.freeze({ focus: 25, shortBreak: 5, longBreak: 15 }),
  deep: Object.freeze({ focus: 50, shortBreak: 10, longBreak: 20 }),
});
const DEFAULTS = Object.freeze({
  ...PRESETS.standard, mode: 'manual', preset: 'standard', miniPinned: false, theme: 'luna', bellVolume: 100,
  cornerRadius: 32, autoHideActions: true,
});
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const BELL_KINDS = {
  classEnd: 'class-end.wav',
  classStart: 'class-start.wav',
};
const AUDIO_TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const HEADER_LIMIT = 2048;
const THEMES = new Set([
  'luna', 'sound', 'koi', 'calibre', 'sail', 'sand',
  'road', 'munch', 'door', 'rail', 'whale',
]);

function validMode(value) {
  return value === 'manual' || value === 'auto';
}

function validPreset(preset) {
  return preset === 'standard' || preset === 'deep' || preset === 'custom';
}

function validTheme(theme) {
  return THEMES.has(theme);
}

function validAppearance(value) {
  return value === 'light' || value === 'dark' || value === 'system';
}

function validRadius(value) {
  return Number.isInteger(value) && value >= 18 && value <= 42;
}

function validBellVolume(volume) {
  return Number.isInteger(volume) && volume >= 0 && volume <= 100;
}

function sameTiming(first, second) {
  return first.focus === second.focus && first.shortBreak === second.shortBreak && first.longBreak === second.longBreak;
}

function normalizeSettings(candidate, strict = false) {
  const theme = validTheme(candidate?.theme) ? candidate.theme : DEFAULTS.theme;
  // Older profiles stored brightness implicitly in their choice of theme.
  const defaultAppearance = ['gold', 'gravity', 'signal', 'bloom'].includes(candidate?.theme) ? 'dark' : 'light';
  if (strict && candidate?.appearance !== undefined && !validAppearance(candidate.appearance)) {
    throw new Error('请选择浅色、深色或跟随系统。');
  }
  if (strict && candidate?.cornerRadius !== undefined && !validRadius(candidate.cornerRadius)) {
    throw new Error('圆角请输入 18 到 42 之间的整数。');
  }
  if (strict && candidate?.autoHideActions !== undefined && typeof candidate.autoHideActions !== 'boolean') {
    throw new Error('请确认迷你钟按键的显示方式。');
  }
  const settings = {
    focus: validMinutes(candidate?.focus) ? candidate.focus : DEFAULTS.focus,
    shortBreak: validMinutes(candidate?.shortBreak) ? candidate.shortBreak : DEFAULTS.shortBreak,
    longBreak: validMinutes(candidate?.longBreak) ? candidate.longBreak : DEFAULTS.longBreak,
    mode: validMode(candidate?.mode) ? candidate.mode : DEFAULTS.mode,
    miniPinned: candidate?.miniPinned === true,
    cornerRadius: validRadius(candidate?.cornerRadius) ? candidate.cornerRadius : DEFAULTS.cornerRadius,
    autoHideActions: typeof candidate?.autoHideActions === 'boolean' ? candidate.autoHideActions : DEFAULTS.autoHideActions,
    theme,
    appearance: validAppearance(candidate?.appearance) ? candidate.appearance : defaultAppearance,
    bellVolume: validBellVolume(candidate?.bellVolume) ? candidate.bellVolume : DEFAULTS.bellVolume,
  };
  settings.preset = validPreset(candidate?.preset) ? candidate.preset
    : sameTiming(settings, PRESETS.standard) ? 'standard' : 'custom';
  settings.routines = readSavedRoutines(candidate?.routines);
  settings.routineId = settings.routines.some((routine) => routine.id === candidate?.routineId) ? candidate.routineId : null;
  if (candidate?.workspace !== undefined) {
    try {
      settings.workspace = readWorkspace(candidate.workspace);
    } catch (error) {
      if (strict) throw error;
    }
  }
  return settings;
}

function withWorkspace(settings) {
  return settings.workspace ? settings : { ...settings, workspace: migrateWorkspace(settings, PRESETS) };
}

function timerSettings(settings) {
  const times = settings.preset === 'custom' ? settings : PRESETS[settings.preset];
  const resolved = {
    focus: times.focus, shortBreak: times.shortBreak, longBreak: times.longBreak, mode: settings.mode, preset: settings.preset,
  };
  if (settings.workspace) {
    const { activities, activityId, routines } = settings.workspace;
    const { name, routineId } = activities.find(({ id }) => id === activityId);
    return { ...resolved, activity: { id: activityId, name }, routine: routines.find(({ id }) => id === routineId) };
  }
  const routine = settings.routines?.find(({ id }) => id === settings.routineId);
  if (routine) resolved.routine = routine;
  return resolved;
}

function writeAtomically(target, data) {
  const temporary = `${target}.tmp`;
  fs.writeFileSync(temporary, data);
  fs.renameSync(temporary, target);
}

function isAudioHeader(header) {
  return typeof header?.name === 'string' && header.name.length > 0 &&
    AUDIO_TYPES[path.extname(header.name).toLowerCase()] === header.type &&
    typeof header.type === 'string';
}

class Preferences {
  constructor(directory, assets) {
    this.directory = directory;
    this.assets = assets;
    this.settingsPath = path.join(directory, 'settings.json');
    this.historyPath = path.join(directory, 'focus-history.json');
    fs.mkdirSync(directory, { recursive: true });
  }

  load() {
    try {
      return normalizeSettings(JSON.parse(fs.readFileSync(this.settingsPath, 'utf8')));
    } catch {
      return normalizeSettings(DEFAULTS);
    }
  }

  save(candidate) {
    if (!validMinutes(candidate?.focus) || !validMinutes(candidate?.shortBreak) ||
        !validMinutes(candidate?.longBreak) || !validMode(candidate?.mode)) {
      throw new Error(`时长请输入 ${MIN_MINUTES}–${MAX_MINUTES} 分钟内的整数。`);
    }
    const settings = normalizeSettings(candidate, true);
    writeAtomically(this.settingsPath, JSON.stringify(settings, null, 2) + '\n');
    return settings;
  }

  loadFocusHistory() {
    let records;
    try {
      records = JSON.parse(fs.readFileSync(this.historyPath, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    if (!Array.isArray(records)) throw new Error('专注记录格式无效。');
    return records.filter((record) => typeof record?.activityId === 'string' &&
      typeof record.activityName === 'string' && Number.isFinite(record.endedAt) && validMinutes(record.minutes));
  }

  saveFocusHistory(records) {
    writeAtomically(this.historyPath, JSON.stringify(records) + '\n');
  }

  audioPath(kind) {
    if (!Object.hasOwn(BELL_KINDS, kind)) throw new Error('铃声类型无效。');
    return path.join(this.directory, `${kind}.audio`);
  }

  readCustom(kind, includeBytes) {
    const filename = this.audioPath(kind);
    let handle;
    try {
      handle = fs.openSync(filename, 'r');
      const headerBytes = Buffer.alloc(HEADER_LIMIT);
      const length = fs.readSync(handle, headerBytes);
      const separator = headerBytes.subarray(0, length).indexOf(10);
      if (separator < 0) return null;
      const header = JSON.parse(headerBytes.toString('utf8', 0, separator));
      const start = separator + 1;
      const size = fs.fstatSync(handle).size - start;
      if (!isAudioHeader(header) || size <= 0 || size > MAX_AUDIO_BYTES) return null;
      if (!includeBytes) return header;
      const bytes = Buffer.alloc(size);
      if (fs.readSync(handle, bytes, 0, size, start) !== size) return null;
      return { ...header, bytes };
    } catch {
      return null;
    } finally {
      if (handle !== undefined) fs.closeSync(handle);
    }
  }

  ringtoneNames() {
    return Object.fromEntries(Object.keys(BELL_KINDS).map((kind) => [kind, this.readCustom(kind, false)?.name ?? null]));
  }

  readRingtone(kind, useBuiltIn = false) {
    if (!Object.hasOwn(BELL_KINDS, kind)) throw new Error('铃声类型无效。');
    if (!useBuiltIn) {
      const custom = this.readCustom(kind, true);
      if (custom) return custom;
    }
    return { name: null, type: 'audio/wav', bytes: fs.readFileSync(path.join(this.assets, BELL_KINDS[kind])) };
  }

  storeRingtone(kind, { name, type, bytes }) {
    const header = Buffer.from(JSON.stringify({ name, type }) + '\n');
    if (!isAudioHeader({ name, type }) || header.length > HEADER_LIMIT ||
        bytes.length === 0 || bytes.length > MAX_AUDIO_BYTES) throw new Error('音频文件无效。');
    writeAtomically(this.audioPath(kind), Buffer.concat([header, bytes]));
  }

  resetRingtone(kind) {
    const filename = this.audioPath(kind);
    try {
      fs.unlinkSync(filename);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

module.exports = { Preferences, MAX_AUDIO_BYTES, AUDIO_TYPES, timerSettings, sameTiming, validTheme, validAppearance, validBellVolume, withWorkspace };
