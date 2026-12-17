const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Preferences, timerSettings, validTheme } = require('../src/preferences');
const { readRoutine } = require('../src/routines');

const assets = path.join(__dirname, '..', 'assets');
const DEFAULTS = {
  focus: 25, shortBreak: 5, longBreak: 15, mode: 'manual', preset: 'standard', miniPinned: false, theme: 'luna',
  cornerRadius: 32, autoHideActions: true,
  routines: [], routineId: null, bellVolume: 100, appearance: 'light',
};

function profile() {
  return new Preferences(fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-preferences-')), assets);
}

test('settings survive a new instance and reject invalid inputs without losing the last save', () => {
  const preferences = profile();
  assert.deepEqual(preferences.load(), DEFAULTS);
  const saved = { ...DEFAULTS, focus: 50, shortBreak: 10, longBreak: 20, mode: 'auto', preset: 'custom', theme: 'sound', bellVolume: 0 };
  preferences.save(saved);
  assert.throws(() => preferences.save({ ...saved, focus: 0 }));
  assert.throws(() => preferences.save({ ...saved, mode: 'sometimes' }));
  assert.deepEqual(new Preferences(preferences.directory, assets).load(), saved);
});

test('unreadable or partial settings fall back to defaults for affected values', () => {
  const preferences = profile();
  fs.writeFileSync(preferences.settingsPath, '{');
  assert.deepEqual(preferences.load(), DEFAULTS);
  fs.writeFileSync(preferences.settingsPath, '{"focus":45,"shortBreak":-3,"theme":"invalid","bellVolume":101}');
  assert.deepEqual(preferences.load(), { ...DEFAULTS, focus: 45, preset: 'custom' });
});

test('retired themes fall back to Luna without changing other saved preferences', () => {
  const preferences = profile();
  const saved = { ...DEFAULTS, miniPinned: true, bellVolume: 35 };
  for (const theme of ['dark', 'light', 'mist']) {
    assert.equal(validTheme(theme), false);
    fs.writeFileSync(preferences.settingsPath, JSON.stringify({ ...saved, theme }));
    assert.deepEqual(preferences.load(), saved);
  }
});

test('legacy themes retain their brightness when appearance is missing or damaged', () => {
  const preferences = profile();
  for (const theme of ['frost', 'tide', 'gold', 'gravity', 'signal', 'bloom']) {
    for (const appearance of [undefined, 'invalid']) {
      fs.writeFileSync(preferences.settingsPath, JSON.stringify({ theme, appearance, bellVolume: 17 }));
      assert.deepEqual(preferences.load(), {
        ...DEFAULTS, bellVolume: 17, appearance: ['frost', 'tide'].includes(theme) ? 'light' : 'dark',
      });
    }
  }
});

test('retired themes preserve explicit appearance and independent clock controls', () => {
  const preferences = profile();
  const saved = { ...DEFAULTS, appearance: 'light', miniPinned: true, bellVolume: 17, autoHideActions: false, cornerRadius: 42 };
  fs.writeFileSync(preferences.settingsPath, JSON.stringify({ ...saved, theme: 'gravity' }));
  assert.deepEqual(preferences.load(), saved);
});

test('window options round-trip, validate before writing and recover individually', () => {
  const preferences = profile();
  for (const cornerRadius of [18, 32, 42]) {
    const saved = { ...DEFAULTS, cornerRadius, autoHideActions: false, appearance: 'system', theme: 'koi' };
    preferences.save(saved);
    for (const invalid of [17, 43, 27.5, '32', null]) {
      assert.throws(() => preferences.save({ ...saved, cornerRadius: invalid }), /圆角/);
    }
    assert.throws(() => preferences.save({ ...saved, autoHideActions: 'false' }), /按键/);
    assert.deepEqual(preferences.load(), saved);
  }
  fs.writeFileSync(preferences.settingsPath, JSON.stringify({ theme: 'sail', autoHideActions: 1, cornerRadius: -1 }));
  assert.deepEqual(preferences.load(), { ...DEFAULTS, theme: 'sail' });
});

const themes = [
  'luna', 'sound', 'koi', 'calibre', 'sail', 'sand',
  'road', 'munch', 'door', 'rail', 'whale',
];

test('theme menu includes every supported design once', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  const menu = html.match(/<select id="theme-choice"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual(Array.from(menu.matchAll(/<option value="([^"]+)"/g), entry => entry[1]), themes);
});

test('theme scripts register a description and a menu swatch for each clock face', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
  const context = vm.createContext();
  for (const [, name] of read('index.html').matchAll(/<script defer src="\.\/(story-scenes\.js|scene-art\.js)"/g)) {
    vm.runInContext(read(name), context, { filename: name });
  }
  const scenes = vm.runInContext('clockScenes', context);
  assert.deepEqual(Object.keys(scenes), themes);
  const css = read('scene-themes.css');
  for (const theme of themes) {
    assert.ok(scenes[theme].description.trim());
    assert.ok(css.includes(`option[value="${theme}"]`), theme);
  }
});

test('all themes persist all three appearances independently and reject invalid changes', () => {
  const preferences = profile();
  for (const theme of themes) {
    assert.equal(validTheme(theme), true);
    for (const appearance of ['light', 'dark', 'system']) {
      const saved = { ...DEFAULTS, theme, appearance, miniPinned: true, bellVolume: 24 };
      preferences.save(saved);
      assert.throws(() => preferences.save({ ...saved, appearance: 'invalid' }), /跟随系统/);
      assert.deepEqual(new Preferences(preferences.directory, assets).load(), saved);
    }
  }
});

test('existing v1 durations carry into a custom preset and can be reused after switching', () => {
  const preferences = profile();
  const oldSettings = { focus: 17, shortBreak: 4, longBreak: 12, mode: 'auto' };
  fs.writeFileSync(preferences.settingsPath, JSON.stringify(oldSettings));
  const migrated = preferences.load();
  assert.deepEqual(migrated, { ...DEFAULTS, ...oldSettings, preset: 'custom' });

  preferences.save({ ...migrated, preset: 'deep', miniPinned: true });
  const selected = preferences.load();
  assert.deepEqual(timerSettings(selected), { focus: 50, shortBreak: 10, longBreak: 20, mode: 'auto', preset: 'deep' });
  assert.equal(selected.miniPinned, true);
  preferences.save({ ...selected, preset: 'custom' });
  assert.deepEqual(timerSettings(preferences.load()), { ...oldSettings, preset: 'custom' });
});

test('named routines, order and selection persist without replacing existing timings', () => {
  const preferences = profile();
  const routine = readRoutine({
    name: '  学习流程  ', repeat: true,
    steps: [{ phase: 'shortBreak', minutes: 3 }, { phase: 'focus', minutes: 28 }, { phase: 'longBreak', minutes: 12 }],
  }, 'study-1');
  preferences.save({ ...DEFAULTS, focus: 17, routines: [routine], routineId: routine.id, miniPinned: true });
  const loaded = new Preferences(preferences.directory, assets).load();
  assert.equal(loaded.focus, 17);
  assert.equal(loaded.miniPinned, true);
  assert.deepEqual(timerSettings(loaded).routine, routine);
  assert.equal(loaded.routines[0].name, '学习流程');

  const corrupted = [routine, { ...routine, id: 'invalid', steps: [{ phase: 'focus', minutes: 250 }] }];
  fs.writeFileSync(preferences.settingsPath, JSON.stringify({ ...loaded, routines: corrupted, routineId: 'invalid' }));
  const recovered = preferences.load();
  assert.deepEqual(recovered.routines, [routine]);
  assert.equal(recovered.routineId, null);
  assert.equal(recovered.focus, 17);
});

test('routine validation rejects an empty name, bad duration, or a break-only sequence', () => {
  const steps = [{ phase: 'focus', minutes: 25 }];
  assert.throws(() => readRoutine({ name: ' ', steps }, 'blank'));
  assert.throws(() => readRoutine({ name: '坏时长', steps: [{ phase: 'focus', minutes: 2.5 }] }, 'fractional'));
  assert.throws(() => readRoutine({ name: '纯休息', steps: [{ phase: 'shortBreak', minutes: 5 }] }, 'rest'));
  assert.throws(() => readRoutine({ name: '缺步骤', steps: [, ...steps] }, 'sparse'));
});

test('both bells are saved independently and read without the original file', () => {
  const preferences = profile();
  const first = fs.readFileSync(path.join(assets, 'class-start.wav'));
  const second = fs.readFileSync(path.join(assets, 'class-end.wav'));
  preferences.storeRingtone('classEnd', { name: '下课铃.wav', type: 'audio/wav', bytes: first });
  preferences.storeRingtone('classStart', { name: '上课铃.wav', type: 'audio/wav', bytes: second });
  const reopened = new Preferences(preferences.directory, assets);
  assert.deepEqual(reopened.ringtoneNames(), { classEnd: '下课铃.wav', classStart: '上课铃.wav' });
  assert.deepEqual(reopened.readRingtone('classEnd').bytes, first);
  assert.deepEqual(reopened.readRingtone('classStart').bytes, second);
  assert.throws(() => reopened.storeRingtone('classStart', { name: '错误.bin', type: 'audio/wav', bytes: first }));
  assert.deepEqual(reopened.readRingtone('classStart').bytes, second);
  reopened.resetRingtone('classEnd');
  assert.equal(reopened.readRingtone('classEnd').name, null);
  assert.deepEqual(reopened.readRingtone('classStart').bytes, second);
});

test('a broken local bell falls back to built-in audio and cannot select another file slot', () => {
  const preferences = profile();
  fs.writeFileSync(path.join(preferences.directory, 'classEnd.audio'), 'broken');
  const fallback = preferences.readRingtone('classEnd');
  assert.equal(fallback.name, null);
  assert.equal(fallback.bytes.toString('ascii', 0, 4), 'RIFF');
  assert.throws(() => preferences.readRingtone('../settings.json'));
});
