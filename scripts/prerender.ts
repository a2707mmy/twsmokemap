// 建置後執行（npm run build 的最後一步）：以 dist/index.html 為樣板，產生
//   - 每個吸菸區一頁：dist/area/<代碼>/index.html
//   - 分頁：dist/rules/、dist/report/、dist/contact/
//   - 首頁：套用 src/lib/seo.ts 的標題與描述，並附上全部吸菸區連結
//   - dist/sitemap.xml（列出上述所有網址）
// 各頁的 <title>、描述、canonical、og/twitter、JSON-LD 都是靜態 HTML，
// 搜尋引擎與 LINE / FB 分享預覽不必執行 JS 就讀得到。真人打開時仍是同一個 React App，
// 由網址（src/lib/routes.ts）決定顯示哪個分頁、選取哪個吸菸區。

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FAQ, RULES } from '../src/features/rules/rulesData';
import { distanceMeters, formatWalk } from '../src/lib/geo';
import { areaPath, TAB_PATHS } from '../src/lib/routes';
import {
  areaLabel,
  areaMeta,
  HOME_META,
  PAGE_META,
  SITE_NAME,
  SITE_URL,
  splitNote,
  type PageMeta,
} from '../src/lib/seo';
import { areaSlug } from '../src/lib/slug';
import { parseSeedSql, type SeedArea } from './seed';

const DIST = 'dist';
const SEED = 'supabase/seed-taipei.sql';
const NEARBY_COUNT = 5;

// ── 工具 ────────────────────────────────────────────────
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON-LD 內容：避免字串中的 </script> 提早結束標籤 */
const jsonLd = (data: unknown) => JSON.stringify(data, null, 2).replace(/</g, '\\u003c');

const absUrl = (path: string) => SITE_URL + path;

/** 只替換一次，找不到就讓建置失敗（樣板改壞時才不會默默產生錯誤頁面） */
function replaceOnce(html: string, pattern: RegExp, replacement: string, what: string): string {
  if (!pattern.test(html)) throw new Error(`prerender：樣板找不到 ${what}（${pattern}）`);
  return html.replace(pattern, () => replacement);
}

interface PageSpec {
  path: string;
  meta: PageMeta;
  ld: unknown;
  /** #root 內的靜態內容（放在 <noscript>，供不執行 JS 的讀取者） */
  body: string;
}

function renderPage(template: string, p: PageSpec): string {
  const url = absUrl(p.path);
  const t = esc(p.meta.title);
  const d = esc(p.meta.description);
  let html = template;
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${t}</title>`, 'title');
  html = replaceOnce(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`, 'description');
  html = replaceOnce(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`, 'canonical');
  html = replaceOnce(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`, 'og:title');
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`, 'og:description');
  html = replaceOnce(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`, 'og:url');
  html = replaceOnce(html, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${t}" />`, 'twitter:title');
  html = replaceOnce(html, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${d}" />`, 'twitter:description');
  html = replaceOnce(
    html,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${jsonLd(p.ld)}\n    </script>`,
    'JSON-LD',
  );
  html = replaceOnce(
    html,
    /<!--seo:body-->[\s\S]*?<!--\/seo:body-->/,
    `<!--seo:body-->\n      <noscript>\n${p.body}\n      </noscript>\n      <!--/seo:body-->`,
    '靜態內容標記 <!--seo:body-->',
  );
  return html;
}

// /rules → dist/rules.html、/area/x → dist/area/x.html。
// 搭配 vercel.json 的 cleanUrls：Vercel 以不帶 .html 的網址提供這些檔案（文件明確保證的行為）。
// 不用 rules/index.html 的資料夾形式，因為沒有結尾斜線時不一定會被當成該頁。
function writePage(path: string, html: string) {
  const file = path === '/' ? join(DIST, 'index.html') : join(DIST, `${path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html, 'utf8');
}

const navLinks = `<p><a href="/">${esc(SITE_NAME)}首頁</a> · <a href="${TAB_PATHS.rules}">吸菸規則</a> · <a href="${TAB_PATHS.report}">回報煙味</a></p>`;
const dataSource = '<p>資料來源：臺北市指定吸菸區（政府資料開放平臺），實際開放情形以現場公告為準。</p>';

// ── 資料 ────────────────────────────────────────────────
const template = readFileSync(join(DIST, 'index.html'), 'utf8');

// 依網址代碼去重（開放資料中有完全重複的列）；不同名稱撞到同一代碼則中止建置
const bySlug = new Map<string, SeedArea>();
for (const a of parseSeedSql(readFileSync(SEED, 'utf8'))) {
  const slug = areaSlug(a.name);
  const prev = bySlug.get(slug);
  if (prev && prev.name !== a.name) {
    throw new Error(`網址代碼碰撞：「${prev.name}」與「${a.name}」都是 ${slug}`);
  }
  if (!prev) bySlug.set(slug, a);
}
const areas = [...bySlug.entries()].map(([slug, a]) => ({ slug, ...a }));
type Area = (typeof areas)[number];

const districtOf = (a: Area) => a.district?.trim() || '其他';

// ── 吸菸區頁 ────────────────────────────────────────────
function areaPage(a: Area): PageSpec {
  const meta = areaMeta(a);
  const label = areaLabel(a.name);
  const { hours, spot, other } = splitNote(a);
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=walking`;
  const nearby = areas
    .filter((b) => b.slug !== a.slug)
    .map((b) => ({ b, d: distanceMeters(a, b) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, NEARBY_COUNT);

  const body = [
    `        <h1>${esc(label)}</h1>`,
    `        <p>地址：台北市${esc(a.district ?? '')}${esc(a.address ?? '')}</p>`,
    hours ? `        <p>開放時間：${esc(hours)}</p>` : '',
    spot ? `        <p>位置說明：${esc(spot)}</p>` : '',
    other ? `        <p>${esc(other)}</p>` : '',
    `        <p><a href="${esc(navUrl)}">以 Google Maps 步行導航到這裡</a></p>`,
    `        <h2>附近其他吸菸區</h2>`,
    `        <ul>`,
    ...nearby.map(
      ({ b, d }) =>
        `          <li><a href="${areaPath(b.slug)}">${esc(areaLabel(b.name))}</a>（${esc(districtOf(b))}，距此${esc(formatWalk(d))}）</li>`,
    ),
    `        </ul>`,
    `        ${navLinks}`,
    `        ${dataSource}`,
  ]
    .filter(Boolean)
    .join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: label,
    description: meta.description,
    url: absUrl(areaPath(a.slug)),
    address: {
      '@type': 'PostalAddress',
      streetAddress: a.address ?? undefined,
      addressLocality: a.district ?? undefined,
      addressRegion: '臺北市',
      addressCountry: 'TW',
    },
    geo: { '@type': 'GeoCoordinates', latitude: a.lat, longitude: a.lng },
    isAccessibleForFree: true,
    publicAccess: true,
  };

  return { path: areaPath(a.slug), meta, ld, body };
}

// ── 首頁（附上依行政區分組的全部吸菸區連結） ─────────────────
function homePage(): PageSpec {
  const groups = new Map<string, Area[]>();
  for (const a of areas) {
    const k = districtOf(a);
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const sections = [...groups.entries()]
    .sort((x, y) => x[0].localeCompare(y[0], 'zh-Hant'))
    .map(
      ([district, list]) =>
        `        <h3>${esc(district)}（${list.length} 處）</h3>\n        <ul>\n` +
        list.map((a) => `          <li><a href="${areaPath(a.slug)}">${esc(areaLabel(a.name))}</a></li>`).join('\n') +
        `\n        </ul>`,
    );

  const body = [
    `        <h1>${esc(SITE_NAME)}：找附近吸菸區・吸煙區</h1>`,
    `        <p>一個協助推動「無菸城市」的公益網站：找附近的合法吸菸區（吸煙區）、回報常聞到煙味的地點、查詢菸害防制規則。</p>`,
    `        ${navLinks}`,
    `        <h2>台北市吸菸區一覽（${areas.length} 處）</h2>`,
    ...sections,
    `        ${dataSource}`,
  ].join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    alternateName: 'TWsmokemap',
    url: absUrl('/'),
    description: HOME_META.description,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    inLanguage: 'zh-Hant-TW',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' },
  };
  return { path: '/', meta: HOME_META, ld, body };
}

// ── 規則頁（內容與 RulesView 同一份資料） ──────────────────
function rulesPage(): PageSpec {
  const body = [
    `        <h1>吸菸規則小百科</h1>`,
    ...RULES.map(
      (r) =>
        `        <h2>${esc(r.title)}</h2>\n        <ul>\n` +
        r.points.map((p) => `          <li>${esc(p)}</li>`).join('\n') +
        `\n        </ul>`,
    ),
    `        <h2>常見問答</h2>`,
    ...FAQ.map((f) => `        <h3>${esc(f.q)}</h3>\n        <p>${esc(f.a)}</p>`),
    `        ${navLinks}`,
  ].join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    name: PAGE_META.rules.title,
    url: absUrl(TAB_PATHS.rules),
    mainEntity: FAQ.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return { path: TAB_PATHS.rules, meta: PAGE_META.rules, ld, body };
}

function simplePage(tab: 'report' | 'contact'): PageSpec {
  const meta = PAGE_META[tab];
  return {
    path: TAB_PATHS[tab],
    meta,
    ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: meta.title, description: meta.description, url: absUrl(TAB_PATHS[tab]) },
    body: `        <h1>${esc(meta.title)}</h1>\n        <p>${esc(meta.description)}</p>\n        <p>本頁需啟用 JavaScript。</p>\n        ${navLinks}`,
  };
}

// ── 輸出 ────────────────────────────────────────────────
const pages: PageSpec[] = [
  homePage(),
  rulesPage(),
  simplePage('report'),
  simplePage('contact'),
  ...areas.map(areaPage),
];
for (const p of pages) writePage(p.path, renderPage(template, p));

// 聯繫頁價值低，不列入 sitemap（仍可被連結到）
const sitemapPaths = pages.map((p) => p.path).filter((p) => p !== TAB_PATHS.contact);
const sitemap =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  sitemapPaths.map((p) => `  <url><loc>${esc(absUrl(p))}</loc></url>`).join('\n') +
  `\n</urlset>\n`;
writeFileSync(join(DIST, 'sitemap.xml'), sitemap, 'utf8');

console.log(`✓ prerender：產生 ${pages.length} 頁（吸菸區 ${areas.length} 頁），sitemap 共 ${sitemapPaths.length} 個網址`);
