'use strict';
const js = require('@eslint/js'), globals = require('globals');

// Приложение состоит из обычных скриптов: каждый файл отдаёт следующим одно или два глобальных имени.
const app = Object.fromEntries(['THREE', 'I18n', '$t', '$n', 'Physics', 'Drills', 'Motion', 'Figures', 'Places', 'World', 'Gfx', 'Humans', 'Rackets', 'CourtKit', 'LandKit', 'GfxLand', 'GfxCourt', 'FeltBall', 'Marks', 'Head', 'Warm', 'SKY', 'COURT_MAPS', 'PEOPLE', 'GfxReal', 'GfxAo', 'SKIES', 'GfxMaterials', 'GfxReflect', 'GfxLight', 'GfxPost', 'Sound', 'CourtMap', 'Coach', 'Board', 'BoardCore', 'SideView', 'Topics', 'QuizCore', 'Theory', 'Icons', 'Home', 'Look', 'SAMPLES', 'SoundEvents', 'SoundImpact', 'SoundSpace', 'SoundCourt', 'SoundMove', 'SoundAround', 'Ears', 'EarsCore', 'SoundMixer', 'SoundAssets'].map(n => [n, 'readonly']));
// Имена, которые проверки в браузере кладут в window сами.
const probe = Object.fromEntries(['__padel', '__bad', '__scan', '__rec', '__on', '__sr', '__D', '__panel', 'Scenarios'].map(n => [n, 'writable']));
const rules = { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }], 'no-useless-assignment': 'warn' };

module.exports = [
  { ignores: ['vendor/', 'drafts/', '_site/', 'js/samples.js', 'js/samples-move.js', 'js/samples-around.js'] },
  js.configs.recommended,
  { rules },
  { files: ['js/**/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...app, module: 'readonly', require: 'readonly' } } },
  { files: ['js/theory.js'], rules: { 'no-redeclare': 'off', 'no-unused-vars': 'off' } },
  { files: ['*.js', 'tests/**/*.js', 'tools/**/*.js'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, THREE: 'readonly', Physics: 'readonly' } } },
  { files: ['tools/panel.js', 'tools/scenarios.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...app, Scenarios: 'readonly', module: 'readonly', require: 'readonly' } } },
  { files: ['tools/**/*.mjs'], languageOptions: { sourceType: 'module', globals: globals.node } },
  { files: ['tests/browser/**/*.js'], languageOptions: { globals: { ...globals.browser, ...app, ...probe } }, rules: { 'no-constant-condition': 'off' } },
  // levels, ball hint and tour
  { files: ['js/**/*.js', 'tests/browser/**/*.js'], languageOptions: { globals: { Levels: 'readonly', Flight: 'readonly', Tour: 'readonly', TourCore: 'readonly', __run: 'writable' } } },
];
