// oxlint が動かないとき（このマシンの Application Control が .node をブロックするとき）だけ使う。
// 呼び出し元は scripts/lint.mjs。CI（Linux）では oxlint がそのまま走るので、ここは通らない。
//
// oxlint の設定（_oxlintrc.json）と同じ重さにそろえる:
//   rules-of-hooks はエラー、それ以外の取りこぼし検出は警告。
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'scripts/**', '*.config.*']
  },
  {
    files: ['src/**/*.{js,jsx}'],
    // ソース中の eslint-disable は oxlint 向けに書いたものがあるので、未使用でも指摘しない
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node }
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // 大文字始まりは JSX で使うコンポーネント（<Row />）。素の ESLint は JSX での使用を数えないので除外
      'no-unused-vars': ['warn', { varsIgnorePattern: '^(_|[A-Z])', argsIgnorePattern: '^_' }],
      'no-unreachable': 'warn',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-self-assign': 'warn',
      'no-constant-condition': ['warn', { checkLoops: false }]
    }
  }
];
