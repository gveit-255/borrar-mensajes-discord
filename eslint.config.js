import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['borrar-en-discord.js', 'node_modules/'] },
  js.configs.recommended,
  {
    // Código que corre en el navegador (dentro de Discord).
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none' }],
    },
  },
  {
    // Herramientas que corren en Node (build y pruebas).
    files: ['generar.js', 'test/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
  },
];
