// npm run lint の入口。
//
// なぜ:
//   2026-12-03、このマシン（Windows ARM64）の Application Control が
//   oxlint のネイティブバイナリ（@oxlint/binding-win32-arm64-msvc の .node）も
//   ブロックするようになった。rollup と同じ現象（CLAUDE.md「環境の罠」）。
//   oxlint には WASM 版が配布されていないので、差し替えでは直せない。
//
// どうするか:
//   まず oxlint を走らせる。ブロックされたときだけ ESLint（純JS）に切り替える。
//   CI（Linux）では oxlint がそのまま走るので、挙動は変わらない。
import { spawnSync } from 'node:child_process';

const run = (cmd, args) =>
  spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32' });

const ox = run('npx', ['--no-install', 'oxlint']);
const out = `${ox.stdout || ''}${ox.stderr || ''}`;

const blocked = /Application Control policy has blocked|Cannot find native binding/.test(out);
if (!blocked) {
  process.stdout.write(ox.stdout || '');
  process.stderr.write(ox.stderr || '');
  process.exit(ox.status ?? 1);
}

console.warn('[lint] oxlint のネイティブバイナリがブロックされたので ESLint で代わりに検査する');
const es = run('npx', ['--no-install', 'eslint', '--config', 'eslint.fallback.config.js', 'src']);
process.stdout.write(es.stdout || '');
process.stderr.write(es.stderr || '');
process.exit(es.status ?? 1);
