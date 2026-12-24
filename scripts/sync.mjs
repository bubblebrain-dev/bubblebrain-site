#!/usr/bin/env node
/**
 * 프로젝트 결과물을 public/<slug>/ 로 옮긴다. 그 폴더만 통째로 바꾸고 다른 곳은 건드리지 않는다.
 *
 *   node scripts/sync.mjs <slug> <결과물 폴더>
 *   예) node ../bubblebrain-site/scripts/sync.mjs offday site/offday     (offday_app 에서)
 *
 * - slug는 projects.json에 있어야 한다.
 * - 결과물 폴더 안의 내용이 곧 https://bubblebrain.dev/<slug>/ 아래가 된다.
 * - projects.json의 required 파일이 하나라도 없으면 아무것도 바꾸지 않는다 (앱이 읽는 주소가 사라지지 않게).
 * - 끝나면 build.mjs로 홈·sitemap을 다시 만든다. 커밋·push는 하지 않는다.
 */
import { existsSync, rmSync, cpSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { loadConfig } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [slug, src] = process.argv.slice(2);
const fail = msg => { console.error('❌ ' + msg); process.exit(1); };

if (!slug || !src) fail('사용법: node scripts/sync.mjs <slug> <결과물 폴더>');
const { cfg, errors } = loadConfig();
if (errors.length) fail('projects.json 오류:\n  - ' + errors.join('\n  - '));
const project = cfg.projects.find(p => p.slug === slug);
if (!project) fail(`projects.json에 "${slug}" 프로젝트가 없어요. 먼저 추가하세요.`);

const from = resolve(process.cwd(), src);
if (!existsSync(from) || !statSync(from).isDirectory()) fail(`결과물 폴더가 없어요: ${from}`);
if (!readdirSync(from).length) fail(`결과물 폴더가 비어 있어요: ${from}`);
const missing = (project.required || []).filter(f => !existsSync(join(from, f)));
if (missing.length) fail(`필수 파일이 없어서 바꾸지 않았어요: ${missing.join(', ')}`);

const to = join(ROOT, 'public', slug);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true, filter: p => !p.endsWith('.DS_Store') });
console.log(`✔ public/${slug}/ ← ${from}`);

execFileSync(process.execPath, [join(ROOT, 'scripts/build.mjs')], { stdio: 'inherit' });
console.log(`\n다음: cd ${ROOT} && git status 로 확인 → 커밋 → push 하면 몇 분 뒤 사이트에 반영돼요.`);
