const { defineConfig, globalIgnores } = require('eslint/config');
const baseConfig = require('expo-module-scripts/eslint.config.base');
const globals = require('globals');

module.exports = defineConfig([
  globalIgnores(['build', 'example']),
  baseConfig,
  { files: ['tests-node/**'], languageOptions: { globals: globals.node } },
]);
