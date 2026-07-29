// @ts-check
import expoConfig from 'eslint-config-expo/flat.js';
import eslintConfigPrettier from 'eslint-config-prettier';

export default [
  {
    ignores: ['dist/**', '.expo/**', 'web-build/**', 'node_modules/**'],
  },
  ...expoConfig,
  {
    rules: {
      'import/order': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  eslintConfigPrettier,
];
