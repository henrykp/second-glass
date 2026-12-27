'use strict';
const js = require('@eslint/js'), globals = require('globals');

// The app consists of plain scripts: each file gives the next ones one or two global names.
const app = Object.fromEntries(['THREE', 'I18n', '$t', '$n', 'Physics', 'Drills', 'Motion', 'Figures', 'Places', 'World', 'Gfx', 'Humans', 'Rackets', 'CourtKit', 'LandKit', 'GfxLand', 'GfxCourt', 'FeltBall', 'Marks', 'Head', 'Warm', 'SKY', 'COURT_MAPS', 'PEOPLE', 'GfxReal', 'GfxAo', 'SKIES', 'GfxMaterials', 'GfxReflect', 'GfxLight', 'GfxPost', 'Sound', 'CourtMap', 'Coach', 'Board', 'BoardCore', 'SideView', 'Topics', 'QuizCore', 'Theory', 'Icons', 'Home', 'Look', 'SAMPLES', 'SoundEvents', 'SoundImpact', 'SoundSpace', 'SoundCourt', 'SoundMove', 'SoundAround', 'Ears', 'EarsCore', 'SoundMixer', 'SoundAssets'].map(n => [n, 'readonly']));
// Names that the browser checks put on window themselves.
const probe = Object.fromEntries(['__padel', '__bad', '__scan', '__rec', '__on', '__sr', '__D', '__panel', 'Scenarios'].map(n => [n, 'writable']));
// Files with Russian comments that the feature branch translates. Delete this list after that branch is in main.
const LATER = ['js/main.js', 'js/drills.js', 'js/scene.js', 'js/marks.js', 'js/map.js', 'js/coach.js', 'js/home.js', 'js/icons.js', 'js/lang/en.js', 'js/lang/es.js', 'tests/browser/smoke.js', 'tests/browser/level.js', 'tests/browser/lang.js', 'tests/lang.test.js', 'tests/spin.test.js'];
// Comments are in English, also those in shader text. Russian is only for text that a user of the app sees.
const english = { create: ctx => {
  const RU = /\p{Script=Cyrillic}/u, say = node => ctx.report({ node, message: 'Write comments in English.' });
  return { Program: () => ctx.sourceCode.getAllComments().filter(c => RU.test(c.value)).forEach(say), TemplateElement: n => { if ((n.value.raw.match(/(?<!:)\/\/.*|\/\*[^]*?\*\//g) || []).some(s => RU.test(s))) say(n); } };
} };
const rules = { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }], 'no-useless-assignment': 'warn' };

module.exports = [
  { ignores: ['vendor/', 'drafts/', '_site/', 'js/samples.js', 'js/samples-move.js', 'js/samples-around.js'] },
  js.configs.recommended,
  { rules },
  { ignores: LATER, plugins: { text: { rules: { english } } }, rules: { 'text/english': 'error' } },
  { files: ['js/**/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...app, module: 'readonly', require: 'readonly' } } },
  { files: ['js/theory.js'], rules: { 'no-redeclare': 'off', 'no-unused-vars': 'off' } },
  { files: ['*.js', 'tests/**/*.js', 'tools/**/*.js'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, THREE: 'readonly', Physics: 'readonly' } } },
  { files: ['tools/panel.js', 'tools/scenarios.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...app, Scenarios: 'readonly', module: 'readonly', require: 'readonly' } } },
  { files: ['tools/**/*.mjs'], languageOptions: { sourceType: 'module', globals: globals.node } },
  { files: ['tests/browser/**/*.js'], languageOptions: { globals: { ...globals.browser, ...app, ...probe } }, rules: { 'no-constant-condition': 'off' } },
  // levels, ball hint and tour
  { files: ['js/**/*.js', 'tests/browser/**/*.js'], languageOptions: { globals: { Levels: 'readonly', Flight: 'readonly', Tour: 'readonly', TourCore: 'readonly', __run: 'writable' } } },
];
