# bubblebrain.dev

bubblebrain의 웹사이트. `public/` 폴더가 그대로 https://bubblebrain.dev 가 된다.
`main`에 push하면 GitHub Actions(`.github/workflows/pages.yml`)가 검사 후 배포한다 (보통 1~2분).

## 구조

```
projects.json          프로젝트 목록과 사이트 정보 (홈 카드·404 링크·소유 확인 태그)
scripts/build.mjs      홈·404·robots·sitemap 생성 + 구조·링크 검사
scripts/sync.mjs       프로젝트 결과물을 public/<slug>/ 로 옮김 (그 폴더만 교체)
public/                배포되는 폴더
  index.html 404.html robots.txt sitemap.xml   ← build.mjs가 만든다. 직접 고치지 말 것
  CNAME .nojekyll
  assets/              홈(루트) 전용: site.css, favicon.png
                       app-icon.png는 예전 링크(og:image 등)를 위해 남겨 둔 OffDay 아이콘
  offday/              OffDay 프로젝트 (offday_app 저장소가 만든다)
  <slug>/              다음 프로젝트들
```

## 규칙

1. **프로젝트는 자기 폴더(`public/<slug>/`)만 쓴다.** 루트 파일이나 다른 프로젝트 폴더는 건드리지 않는다.
2. **프로젝트의 CSS·이미지·아이콘은 자기 폴더 안에 둔다** (`/<slug>/assets/` 등). 루트 `/assets/`는 홈 전용이라, 고쳐도 프로젝트 페이지에 영향이 없다.
3. 프로젝트 페이지의 링크는 사이트 절대 경로(`/offday/...`)로 쓴다. 빌드가 모든 내부 링크를 검사한다.
4. 검색 소유 확인 태그(네이버·구글)는 홈에만 있으면 된다 (`projects.json`의 `site.verify`).
5. sitemap은 자동이다: 각 프로젝트 폴더의 모든 `index.html`이 들어가고, `<meta name="robots" content="noindex">`가 있는 페이지는 빠진다.
6. `projects.json`의 `required`는 지워지면 안 되는 주소다 (예: 앱이 읽는 `/offday/config.json`). sync할 때 하나라도 없으면 아무것도 바꾸지 않는다.

## 자주 하는 일

**프로젝트 페이지 갱신** (예: OffDay — `offday_app`에서)

```bash
npm run site:sync      # site/offday 생성 → 이 저장소 public/offday 로 복사 → 홈·sitemap 재생성
```

그다음 이 저장소에서 확인하고 올린다.

```bash
git status
git add -A && git commit -m "OffDay: …" && git push
```

이 저장소가 `../bubblebrain-site`가 아닌 곳에 있으면 `BUBBLEBRAIN_SITE=/경로 npm run site:sync`.

**새 프로젝트 추가**

1. `projects.json`의 `projects`에 항목을 추가한다.
   - `slug`: 주소가 된다 (`/slug/`). 소문자·숫자·하이픈.
   - `name`, `tagline.ko`/`tagline.en`, `icon`(예: `/slug/assets/icon.png`).
   - `listed: false`로 두면 홈 카드에 안 보인다 (준비 중).
   - `required`: 꼭 있어야 하는 파일 (예: `["index.html"]`).
2. 프로젝트 저장소에서 결과물을 만들고 옮긴다.
   ```bash
   node ../bubblebrain-site/scripts/sync.mjs <slug> <결과물 폴더>
   ```
   손으로 만드는 작은 페이지라면 `public/<slug>/`에 직접 넣어도 된다.
3. `node scripts/build.mjs`로 확인 → 커밋 → push.

**홈 문구·디자인 바꾸기**: `projects.json`(문구)과 `scripts/build.mjs`(틀), `public/assets/site.css`(스타일)를 고치고 `node scripts/build.mjs`.

**미리보기**

```bash
python3 -m http.server 8787 --directory public
```

**검사만**: `node scripts/build.mjs --check` (생성 파일이 최신이 아니거나, 링크가 깨졌거나, 목록에 없는 폴더가 있으면 실패)

## 배포 설정 (한 번 해 둔 것)

- 저장소 Settings → Pages → Source: **GitHub Actions**, Custom domain: `bubblebrain.dev`, Enforce HTTPS.
- DNS: `bubblebrain.dev`의 A 레코드 4개는 GitHub Pages 주소(185.199.108~111.153).
  `www`는 CNAME으로 `pikopikapike.github.io`를 가리키고 있다 (둘 다 같은 GitHub Pages 서버라 그대로 동작한다. 바꾼다면 `bubblebrain-dev.github.io`).
