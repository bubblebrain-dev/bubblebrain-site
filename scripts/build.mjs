#!/usr/bin/env node
/**
 * bubblebrain.dev 루트(홈) 생성기. 의존성 없음 (Node 18+).
 *
 *   node scripts/build.mjs          홈·404·robots·sitemap을 다시 만들고 구조를 검사한다
 *   node scripts/build.mjs --check  파일을 쓰지 않고, 생성 결과가 저장된 것과 다르면 실패한다
 *   node scripts/build.mjs --deploy 배포용(GitHub Actions에서만): 위 생성 뒤, 모든 HTML에 방문 통계 스크립트를 넣는다.
 *                                   저장소의 파일은 바꾸지 않도록 Actions의 작업 사본에서만 쓴다.
 *
 * 이 스크립트가 만드는 파일(직접 고치지 말 것): public/index.html, 404.html, robots.txt, sitemap.xml
 * 프로젝트 폴더(public/<slug>/)는 건드리지 않는다. 각 프로젝트가 scripts/sync.mjs로 자기 폴더만 바꾼다.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const CHECK = process.argv.includes('--check');
const DEPLOY = process.argv.includes('--deploy');

/** public/ 맨 위에 있어도 되는 것: 루트 소유 파일 + projects.json의 프로젝트 폴더 */
const ROOT_OWNED = ['CNAME', '.nojekyll', 'assets', 'index.html', '404.html', 'robots.txt', 'sitemap.xml'];
/** 프로젝트 slug로 쓸 수 없는 이름 */
export const RESERVED = new Set([...ROOT_OWNED.map(n => n.toLowerCase()), 'scripts', 'public', 'api', 'static']);

export function loadConfig() {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'projects.json'), 'utf8'));
  const errors = [];
  const seen = new Set();
  for (const p of cfg.projects) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(p.slug || '')) errors.push(`slug "${p.slug}"는 소문자·숫자·하이픈만 쓸 수 있어요`);
    if (RESERVED.has(p.slug)) errors.push(`slug "${p.slug}"는 예약된 이름이에요`);
    if (seen.has(p.slug)) errors.push(`slug "${p.slug}"가 두 번 있어요`);
    seen.add(p.slug);
    if (!p.name) errors.push(`${p.slug}: name이 없어요`);
    if (p.listed && !(p.tagline && p.tagline.ko && p.tagline.en)) errors.push(`${p.slug}: 홈에 보이려면 tagline.ko/en이 필요해요`);
  }
  return { cfg, errors };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

function main() {
  const { cfg, errors } = loadConfig();
  const { site, projects } = cfg;
  const warnings = [];

  // 구조 검사: 맨 위 항목, 프로젝트 폴더와 필수 파일
  const slugs = new Set(projects.map(p => p.slug));
  for (const name of readdirSync(PUBLIC)) {
    if (name === '.DS_Store') continue;
    if (!ROOT_OWNED.includes(name) && !slugs.has(name)) errors.push(`public/${name}: projects.json에 없는 폴더·파일이에요 (프로젝트라면 projects.json에 추가하세요)`);
  }
  for (const p of projects) {
    const dir = join(PUBLIC, p.slug);
    if (!existsSync(dir)) { (p.listed ? errors : warnings).push(`public/${p.slug}/ 가 아직 없어요`); continue; }
    for (const f of p.required || []) if (!existsSync(join(dir, f))) errors.push(`public/${p.slug}/${f}: 필수 파일이 없어요`);
    if (p.icon && !existsSync(join(PUBLIC, p.icon))) errors.push(`${p.slug}: 아이콘 ${p.icon} 파일이 없어요`);
  }
  // 깨진 내부 링크: 사이트 안 주소(/로 시작)가 실제 파일로 이어지는지 모든 HTML에서 확인한다
  for (const f of walk(PUBLIC).filter(f => f.endsWith('.html'))) {
    const html = readFileSync(f, 'utf8');
    const broken = new Set();
    for (const m of html.matchAll(/(?:href|src)="(\/(?!\/)[^"#?]*)"/g)) {
      const u = decodeURI(m[1]);
      const target = join(PUBLIC, u, u.endsWith('/') ? 'index.html' : '');
      // 홈·404처럼 이 스크립트가 곧 만들 파일은 있는 것으로 본다
      if (!existsSync(target) && !['/', '/404.html', '/sitemap.xml', '/robots.txt'].includes(u)) broken.add(u);
    }
    if (broken.size) errors.push(`${relative(PUBLIC, f)}: 없는 주소로 가는 링크 ${[...broken].join(', ')}`);
  }
  if (errors.length) {
    console.error('❌ 사이트 구조 오류');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }

  const verify = Object.entries(site.verify || {}).map(([k, v]) => `<meta name="${esc(k)}" content="${esc(v)}">`).join('\n');
  const listed = projects.filter(p => p.listed);
  const head = ({ title, description, noindex = false, canonical }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}${noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta name="color-scheme" content="light dark">
${verify}
${canonical ? `<link rel="canonical" href="${site.domain}${canonical}">\n` : ''}<link rel="icon" href="/assets/favicon.png">
<link rel="stylesheet" href="/assets/site.css">
</head>`;

  const files = {};
  files['index.html'] = `${head({ title: site.name, description: `${site.name} — ${listed.map(p => p.name).join(', ')} 등 작은 앱을 만듭니다. / ${site.tagline.en}`, canonical: '/' })}
<body>
<main class="wrap wide center">
  <h1 class="brandname">${esc(site.name)}</h1>
  <p class="lead">${esc(site.tagline.ko)}<br><span class="muted">${esc(site.tagline.en)}</span></p>
  <section class="features${listed.length === 1 ? ' one' : ''}">
${listed.map(p => `    <a class="card app" href="/${p.slug}/">
      ${p.icon ? `<img src="${esc(p.icon)}" alt="" width="56" height="56">` : ''}
      <div><h3>${esc(p.name)}</h3><p>${esc(p.tagline.ko)}<br><span class="muted">${esc(p.tagline.en)}</span></p></div>
    </a>`).join('\n')}
  </section>
  <p class="muted"><a href="mailto:${site.email}">${site.email}</a></p>
</main>
<footer class="foot"><div class="wrap"><p class="muted">© ${site.since} ${esc(site.name)}</p></div></footer>
</body>
</html>
`;
  files['404.html'] = `${head({ title: `404 · ${site.name}`, noindex: true })}
<body>
<main class="wrap center">
  <h1>404</h1>
  <p class="lead">페이지를 찾을 수 없어요. / Page not found.</p>
  <p><a href="/">${site.domain.replace(/^https?:\/\//, '')}</a>${listed.map(p => ` · <a href="/${p.slug}/">${esc(p.name)}</a>`).join('')}</p>
</main>
</body>
</html>
`;
  files['robots.txt'] = `User-agent: *\nAllow: /\nSitemap: ${site.domain}/sitemap.xml\n`;

  // sitemap: 홈 + 각 프로젝트 폴더의 모든 index.html (noindex 페이지는 뺀다)
  const urls = ['/'];
  for (const p of projects) {
    const dir = join(PUBLIC, p.slug);
    if (!existsSync(dir)) continue;
    const pages = walk(dir).filter(f => f.endsWith(`${sep}index.html`))
      .filter(f => !/<meta name="robots" content="[^"]*noindex/.test(readFileSync(f, 'utf8')))
      .map(f => '/' + relative(PUBLIC, dirname(f)).split(sep).join('/') + '/')
      .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
    urls.push(...pages);
  }
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${site.domain}${u}</loc></url>`).join('\n')}\n</urlset>\n`;

  const cname = site.domain.replace(/^https?:\/\//, '') + '\n';
  files['CNAME'] = cname;
  files['.nojekyll'] = '';

  let stale = [];
  for (const [name, content] of Object.entries(files)) {
    const p = join(PUBLIC, name);
    const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
    if (cur === content) continue;
    if (CHECK) stale.push(name); else writeFileSync(p, content);
  }
  for (const w of warnings) console.log('⚠ ' + w);
  if (CHECK && stale.length) {
    console.error(`❌ 생성 파일이 최신이 아니에요: ${stale.join(', ')} (node scripts/build.mjs 를 실행하고 커밋하세요)`);
    process.exit(1);
  }
  console.log(`✔ 홈·404·robots·sitemap ${CHECK ? '최신 상태' : '생성'} (프로젝트 ${projects.length}개, 페이지 ${urls.length}개)`);
  if (DEPLOY) injectAnalytics(site);
}

/**
 * 방문 통계(Cloudflare Web Analytics, 쿠키 없음)를 모든 HTML의 </body> 앞에 넣는다.
 * 프로젝트가 따로 넣을 필요 없이 사이트 전체에 한 번에 적용된다. 토큰이 비어 있으면 아무것도 하지 않는다.
 */
function injectAnalytics(site) {
  const token = site.analytics?.cloudflareToken;
  if (!token) { console.log('ℹ 방문 통계 토큰이 없어 스크립트를 넣지 않았어요 (projects.json site.analytics.cloudflareToken)'); return; }
  if (!/^[a-f0-9]{32}$/i.test(token)) { console.error('❌ cloudflareToken 형식이 이상해요 (32자리 16진수)'); process.exit(1); }
  const tag = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>`;
  let n = 0;
  for (const f of walk(PUBLIC).filter(f => f.endsWith('.html'))) {
    const html = readFileSync(f, 'utf8');
    if (html.includes('cloudflareinsights.com') || !html.includes('</body>')) continue;
    writeFileSync(f, html.replace('</body>', `${tag}\n</body>`));
    n++;
  }
  console.log(`✔ 방문 통계 스크립트를 ${n}개 페이지에 넣었어요`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
