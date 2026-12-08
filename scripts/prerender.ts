// 建置後執行（npm run build 的最後一步）：以 dist/index.html 為樣板，為每個語言產生
//   - 每個吸菸區一頁：/area/<代碼>（日文 /ja/area/<代碼>、韓文 /ko/area/<代碼>）
//   - 分頁：/rules、/report、/contact（日文 /ja/rules …、韓文 /ko/rules …）
//   - 首頁：/、/ja、/ko，套用 src/lib/seo.ts 的標題與描述，並附上全部吸菸區連結
//   - dist/sitemap.xml（列出上述所有網址）
// 各頁的 <title>、描述、canonical、hreflang、og/twitter、JSON-LD 都是靜態 HTML，
// 搜尋引擎與 LINE / FB 分享預覽不必執行 JS 就讀得到。真人打開時仍是同一個 React App，
// 由網址（src/lib/routes.ts）決定語言、分頁與選取的吸菸區。

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FAQ, RULES } from '../src/features/rules/rulesData';
import { districtName, hoursText, spotText } from '../src/i18n/areaText';
import { DICT } from '../src/i18n/dict';
import { HTML_LANG, LANGS, OG_LOCALE, type Lang } from '../src/i18n/lang';
import { distanceMeters, formatWalk } from '../src/lib/geo';
import { areaPath, stationPath, tabPath } from '../src/lib/routes';
import {
  areaLabel,
  areaMeta,
  HOME_META,
  PAGE_META,
  SITE_NAME,
  SITE_URL,
  splitNote,
  stationMeta,
  type PageMeta,
} from '../src/lib/seo';
import { areaSlug } from '../src/lib/slug';
import {
  fromExitText,
  hasStationPage,
  nearbyAreas,
  stationLabel,
  stationsNearArea,
  type MrtStation,
} from '../src/lib/stations';
import stationsData from '../src/data/mrtStations.json';
import { parseSeedSql, type SeedArea } from './seed';

const DIST = 'dist';
const SEED = 'supabase/seed-taipei.sql';
const NEARBY_COUNT = 5;

/** 靜態內容（noscript）用的固定文字 */
const TEXT = {
  zh: {
    keywords: '吸菸區,吸煙區,附近吸菸區,附近吸煙區,台北吸菸區,台北吸煙區,吸菸區地圖,合法吸菸區,菸害防制,禁菸場所,二手菸,煙味回報',
    homeH1: `${SITE_NAME.zh}：找附近吸菸區・吸煙區`,
    homeIntro: '一個協助推動「無菸城市」的公益網站：找附近的合法吸菸區（吸煙區）、回報常聞到煙味的地點、查詢菸害防制規則。',
    listTitle: (n: number) => `台北市吸菸區一覽（${n} 處）`,
    districtCount: (d: string, n: number) => `${d}（${n} 處）`,
    address: '地址：台北市',
    hours: '開放時間：',
    spot: '位置說明：',
    navigate: '以 Google Maps 步行導航到這裡',
    nearby: '附近其他吸菸區',
    fromHere: (district: string, walk: string) => `（${district}，距此${walk}）`,
    home: `${SITE_NAME.zh}首頁`,
    needJs: '本頁需啟用 JavaScript。',
    source: '資料來源：臺北市指定吸菸區（政府資料開放平臺），實際開放情形以現場公告為準。',
    other: '其他',
    mrtSource: '捷運出入口座標：臺北大眾捷運股份有限公司（政府資料開放平臺）。',
  },
  ja: {
    keywords: '喫煙所,喫煙所マップ,喫煙所 地図,台北 喫煙所,台湾 喫煙所,近くの喫煙所,台湾 喫煙ルール,台湾 たばこ 罰金,台湾 電子タバコ',
    homeH1: `${SITE_NAME.ja}：台北で近くの喫煙所を探す`,
    homeIntro: '台北市が指定する公式喫煙所を地図で探せるサイトです。利用時間、徒歩ルート、台湾の喫煙ルールと罰金も日本語で確認できます。',
    listTitle: (n: number) => `台北市の喫煙所一覧（${n} か所）`,
    districtCount: (d: string, n: number) => `${d}（${n} か所）`,
    address: '住所：台北市',
    hours: '利用時間：',
    navigate: 'Google マップでここまでの徒歩ルートを見る',
    nearby: '近くの他の喫煙所',
    fromHere: (district: string, walk: string) => `（${district}、ここから${walk}）`,
    home: `${SITE_NAME.ja} トップ`,
    needJs: 'このページの利用には JavaScript が必要です。',
    source: 'データ出典：台北市指定喫煙所（台湾政府オープンデータ）。実際の利用可否は現地の掲示に従ってください。',
    other: 'その他',
    mrtSource: 'MRT出入口の座標：台北捷運公司（台湾政府オープンデータ）。',
  },
  ko: {
    keywords: '흡연구역,대만 흡연구역,타이베이 흡연구역,흡연구역 지도,근처 흡연구역,흡연실,흡연장,대만 흡연 규칙,대만 담배 벌금,대만 전자담배',
    homeH1: `${SITE_NAME.ko}: 타이베이 근처 흡연구역 찾기`,
    homeIntro: '타이베이시가 지정한 공식 흡연구역을 지도에서 찾을 수 있는 사이트입니다. 이용 시간, 도보 길찾기, 대만의 흡연 규칙과 벌금도 한국어로 확인할 수 있습니다.',
    listTitle: (n: number) => `타이베이시 흡연구역 목록 (${n}곳)`,
    districtCount: (d: string, n: number) => `${d} (${n}곳)`,
    address: '주소: 타이베이시 ',
    hours: '이용 시간: ',
    navigate: 'Google 지도로 이곳까지 도보 길찾기',
    nearby: '근처의 다른 흡연구역',
    fromHere: (district: string, walk: string) => ` (${district}, 여기서 ${walk})`,
    home: `${SITE_NAME.ko} 홈`,
    needJs: '이 페이지를 이용하려면 JavaScript가 필요합니다.',
    source: '데이터 출처: 타이베이시 지정 흡연구역(대만 정부 공공데이터). 실제 이용 가능 여부는 현장 안내문을 따라 주세요.',
    other: '기타',
    mrtSource: ' MRT 출입구 좌표: 타이베이 MRT 공사(대만 정부 공공데이터).',
  },
} satisfies Record<Lang, unknown>;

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
  lang: Lang;
  /** 跨語言辨識「同一頁」用（產生 hreflang） */
  key: string;
  path: string;
  meta: PageMeta;
  ld: unknown;
  /** #root 內的靜態內容（放在 <noscript>，供不執行 JS 的讀取者） */
  body: string;
  inSitemap: boolean;
}

function renderPage(template: string, p: PageSpec, alternates: string): string {
  const url = absUrl(p.path);
  const t = esc(p.meta.title);
  const d = esc(p.meta.description);
  const r = (html: string, pattern: RegExp, replacement: string, what: string) =>
    replaceOnce(html, pattern, replacement, what);
  let html = template;
  html = r(html, /<html lang="[^"]*">/, `<html lang="${HTML_LANG[p.lang]}">`, '<html lang>');
  html = r(html, /<title>[^<]*<\/title>/, `<title>${t}</title>`, 'title');
  html = r(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`, 'description');
  html = r(html, /<meta name="keywords" content="[^"]*" \/>/, `<meta name="keywords" content="${esc(TEXT[p.lang].keywords)}" />`, 'keywords');
  html = r(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`, 'canonical');
  html = r(html, /<!--seo:alternates-->/, alternates, '<!--seo:alternates-->');
  html = r(html, /<meta property="og:site_name" content="[^"]*" \/>/, `<meta property="og:site_name" content="${esc(SITE_NAME[p.lang])}" />`, 'og:site_name');
  html = r(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`, 'og:title');
  html = r(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`, 'og:description');
  html = r(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`, 'og:url');
  html = r(html, /<meta property="og:locale" content="[^"]*" \/>/, `<meta property="og:locale" content="${OG_LOCALE[p.lang]}" />`, 'og:locale');
  if (p.lang === 'ja') {
    // 日文頁載入日文字型（搭配 src/index.css 的 html:lang(ja)）
    html = r(html, /family=Noto\+Sans\+TC:/, 'family=Noto+Sans+JP:', 'Google Fonts 字型連結');
  }
  if (p.lang === 'ko') {
    // 韓文頁載入韓文字型，並保留繁中字型給吸菸區名稱等中文原文（搭配 src/index.css 的 html:lang(ko)）
    html = r(
      html,
      /family=Noto\+Sans\+TC:wght@400;500;700/,
      'family=Noto+Sans+KR:wght@400;500;700&family=Noto+Sans+TC:wght@400;500;700',
      'Google Fonts 字型連結',
    );
  }
  html = r(html, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${t}" />`, 'twitter:title');
  html = r(html, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${d}" />`, 'twitter:description');
  html = r(
    html,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${jsonLd(p.ld)}\n    </script>`,
    'JSON-LD',
  );
  html = r(
    html,
    /<!--seo:body-->[\s\S]*?<!--\/seo:body-->/,
    `<!--seo:body-->\n      <noscript>\n${p.body}\n      </noscript>\n      <!--/seo:body-->`,
    '靜態內容標記 <!--seo:body-->',
  );
  return html;
}

// /rules → dist/rules.html、/area/x → dist/area/x.html、/ja → dist/ja.html。
// 搭配 vercel.json 的 cleanUrls：Vercel 以不帶 .html 的網址提供這些檔案（文件明確保證的行為）。
// 不用 rules/index.html 的資料夾形式，因為沒有結尾斜線時不一定會被當成該頁。
function writePage(path: string, html: string) {
  const files = path === '/' ? [join(DIST, 'index.html')] : [join(DIST, `${path}.html`)];
  // /ja、/ko 同時是 /ja/rules 等頁的資料夾，另放一份 index.html，讓 /ja/、/ko/ 也一定讀得到
  if (LANGS.some((l) => l !== 'zh' && path === tabPath('find', l))) {
    files.push(join(DIST, path, 'index.html'));
  }
  for (const file of files) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html, 'utf8');
  }
}

const navLinks = (lang: Lang) => {
  const tabs = DICT[lang].tabs;
  return `<p><a href="${tabPath('find', lang)}">${esc(TEXT[lang].home)}</a> · <a href="${tabPath('rules', lang)}">${esc(tabs.rules)}</a> · <a href="${tabPath('report', lang)}">${esc(tabs.report)}</a> · <a href="${tabPath('stations', lang)}">${esc(tabs.stations)}</a></p>`;
};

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

const districtOf = (a: Area, lang: Lang) => districtName(a.district, lang) || TEXT[lang].other;

/** 位置說明：中文直接顯示；日文顯示譯文並附原文（現地表記），沒有譯文時只顯示原文並標註 */
function spotLines(spot: string | null, lang: Lang): string {
  if (!spot) return '';
  if (lang === 'zh') return `        <p>${TEXT.zh.spot}${esc(spot)}</p>`;
  const d = DICT[lang].detail;
  const translated = spotText(spot, lang);
  const orig = `<span lang="zh-Hant">${esc(spot)}</span>`;
  return translated
    ? `        <p>${d.spot}${d.colon}${esc(translated)}</p>
        <p>${d.spotOriginal}${d.colon}${orig}</p>`
    : `        <p>${d.spotUntranslated}${d.colon}${orig}</p>`;
}

// ── 吸菸區頁 ────────────────────────────────────────────
function areaPage(a: Area, lang: Lang): PageSpec {
  const tx = TEXT[lang];
  const meta = areaMeta(a, lang);
  const label = areaLabel(a.name, lang);
  const { hours, spot, other } = splitNote(a);
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=walking`;
  const nearby = areas
    .filter((b) => b.slug !== a.slug)
    .map((b) => ({ b, d: distanceMeters(a, b) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, NEARBY_COUNT);

  const body = [
    `        <h1>${esc(label)}</h1>`,
    `        <p>${tx.address}${esc(districtName(a.district, lang))}${esc(a.address ?? '')}</p>`,
    hours ? `        <p>${tx.hours}${esc(hoursText(hours, lang))}</p>` : '',
    spotLines(spot, lang),
    other ? `        <p lang="zh-Hant">${esc(other)}</p>` : '',
    nearStationsLine(a, lang),
    `        <p><a href="${esc(navUrl)}">${tx.navigate}</a></p>`,
    `        <h2>${tx.nearby}</h2>`,
    `        <ul>`,
    ...nearby.map(
      ({ b, d }) =>
        `          <li><a href="${areaPath(b.slug, lang)}">${esc(areaLabel(b.name, lang))}</a>${esc(tx.fromHere(districtOf(b, lang), formatWalk(d, lang)))}</li>`,
    ),
    `        </ul>`,
    `        ${navLinks(lang)}`,
    `        <p>${tx.source}</p>`,
  ]
    .filter(Boolean)
    .join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: label,
    description: meta.description,
    url: absUrl(areaPath(a.slug, lang)),
    address: {
      '@type': 'PostalAddress',
      streetAddress: a.address ?? undefined,
      addressLocality: districtName(a.district, lang) || undefined,
      addressRegion: { zh: '臺北市', ja: '台北市', ko: '타이베이시' }[lang],
      addressCountry: 'TW',
    },
    geo: { '@type': 'GeoCoordinates', latitude: a.lat, longitude: a.lng },
    isAccessibleForFree: true,
    publicAccess: true,
  };

  return { lang, key: `area:${a.slug}`, path: areaPath(a.slug, lang), meta, ld, body, inSitemap: true };
}

// ── 首頁（附上依行政區分組的全部吸菸區連結） ─────────────────
function homePage(lang: Lang): PageSpec {
  const tx = TEXT[lang];
  const groups = new Map<string, Area[]>();
  for (const a of areas) {
    const k = districtOf(a, lang);
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const sections = [...groups.entries()]
    .sort((x, y) => x[0].localeCompare(y[0], HTML_LANG[lang]))
    .map(
      ([district, list]) =>
        `        <h3>${esc(tx.districtCount(district, list.length))}</h3>\n        <ul>\n` +
        list.map((a) => `          <li><a href="${areaPath(a.slug, lang)}">${esc(areaLabel(a.name, lang))}</a></li>`).join('\n') +
        `\n        </ul>`,
    );

  const body = [
    `        <h1>${esc(tx.homeH1)}</h1>`,
    `        <p>${esc(tx.homeIntro)}</p>`,
    `        ${navLinks(lang)}`,
    `        <h2>${esc(tx.listTitle(areas.length))}</h2>`,
    ...sections,
    `        <p>${tx.source}</p>`,
  ].join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME[lang],
    alternateName: 'TWsmokemap',
    url: absUrl(tabPath('find', lang)),
    description: HOME_META[lang].description,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    inLanguage: HTML_LANG[lang],
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' },
  };
  return { lang, key: 'find', path: tabPath('find', lang), meta: HOME_META[lang], ld, body, inSitemap: true };
}

// ── 規則頁（內容與 RulesView 同一份資料） ──────────────────
function rulesPage(lang: Lang): PageSpec {
  const t = DICT[lang].rules;
  const body = [
    `        <h1>${esc(t.heading)}</h1>`,
    `        <p>${esc(t.intro)}</p>`,
    ...RULES[lang].map(
      (r) =>
        `        <h2>${esc(r.title)}</h2>\n        <ul>\n` +
        r.points.map((p) => `          <li>${esc(p)}</li>`).join('\n') +
        `\n        </ul>`,
    ),
    `        <h2>${esc(t.faq)}</h2>`,
    ...FAQ[lang].map((f) => `        <h3>${esc(f.q)}</h3>\n        <p>${esc(f.a)}</p>`),
    `        ${navLinks(lang)}`,
  ].join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    name: PAGE_META[lang].rules.title,
    url: absUrl(tabPath('rules', lang)),
    inLanguage: HTML_LANG[lang],
    mainEntity: FAQ[lang].map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return { lang, key: 'rules', path: tabPath('rules', lang), meta: PAGE_META[lang].rules, ld, body, inSitemap: true };
}

function simplePage(tab: 'report' | 'contact', lang: Lang): PageSpec {
  const meta = PAGE_META[lang][tab];
  const path = tabPath(tab, lang);
  return {
    lang,
    key: tab,
    path,
    meta,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: meta.title,
      description: meta.description,
      url: absUrl(path),
      inLanguage: HTML_LANG[lang],
    },
    body: `        <h1>${esc(meta.title)}</h1>\n        <p>${esc(meta.description)}</p>\n        <p>${TEXT[lang].needJs}</p>\n        ${navLinks(lang)}`,
    // 聯繫頁價值低，不列入 sitemap（仍可被連結到）
    inSitemap: tab !== 'contact',
  };
}

// ── 捷運站頁 ──────────────────────────────────────────
// 只產生「最近的吸菸區在步行約 10 分鐘內」的車站（與前端 StationsView 同一套判斷）
const stationItems = (stationsData as MrtStation[])
  .map((station) => ({ station, nearby: nearbyAreas(station, areas) }))
  .filter((x) => hasStationPage(x.nearby));
type StationItem = (typeof stationItems)[number];
const stationPageSlugs = new Set(stationItems.map((x) => x.station.slug));

/** 吸菸區頁的「附近捷運站」：連到車站頁（與前端 AreaDetail 同一套判斷） */
function nearStationsLine(a: Area, lang: Lang): string {
  const near = stationsNearArea(a, stationsData as MrtStation[]);
  if (!near.length) return '';
  const d = DICT[lang].detail;
  const items = near.map((n) => {
    if (!stationPageSlugs.has(n.station.slug)) throw new Error(`${a.name} 連到沒有車站頁的 ${n.station.name}`);
    const walk = fromExitText(n.exit, formatWalk(n.distance, lang), lang);
    return `<a href="${stationPath(n.station.slug, lang)}">${esc(stationLabel(n.station.name))}</a>${esc(lang === 'ko' ? ` (${walk})` : `（${walk}）`)}`;
  });
  return `        <p>🚇 ${esc(d.nearStation)}${esc(d.colon)}${items.join(lang === 'ko' ? ', ' : '、')}</p>`;
}

function stationPage({ station, nearby }: StationItem, lang: Lang): PageSpec {
  const tx = TEXT[lang];
  const st = DICT[lang].stations;
  const label = stationLabel(station.name);
  const meta = stationMeta(station, nearby, lang);
  const body = [
    `        <h1>${esc(st.heading(label))}</h1>`,
    `        <p>${esc(st.note)}</p>`,
    `        <ol>`,
    ...nearby.map(({ area, distance, exit }) => {
      const how = fromExitText(exit, formatWalk(distance, lang), lang);
      return `          <li><a href="${areaPath(area.slug, lang)}">${esc(areaLabel(area.name, lang))}</a>：${esc(how)}（${esc(area.address ?? '')}）</li>`;
    }),
    `        </ol>`,
    `        <p><a href="${tabPath('stations', lang)}">${esc(st.back)}</a></p>`,
    `        ${navLinks(lang)}`,
    `        <p>${tx.source}${tx.mrtSource}</p>`,
  ].join('\n');
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: meta.title,
    description: meta.description,
    url: absUrl(stationPath(station.slug, lang)),
    itemListElement: nearby.map(({ area }, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: areaLabel(area.name, lang),
      url: absUrl(areaPath(area.slug, lang)),
    })),
  };
  return {
    lang,
    key: `station:${station.slug}`,
    path: stationPath(station.slug, lang),
    meta,
    ld,
    body,
    inSitemap: true,
  };
}

function stationsIndexPage(lang: Lang): PageSpec {
  const tx = TEXT[lang];
  const st = DICT[lang].stations;
  const meta = PAGE_META[lang].stations;
  const body = [
    `        <h1>${esc(st.indexTitle)}</h1>`,
    `        <p>${esc(st.indexIntro(stationItems.length))}</p>`,
    `        <ul>`,
    ...stationItems.map(({ station, nearby }) => {
      const near = `${st.nearest} ${nearby[0].area.name}・${formatWalk(nearby[0].distance, lang)}（${st.countNearby(nearby.length)}）`;
      return `          <li><a href="${stationPath(station.slug, lang)}">${esc(stationLabel(station.name))}</a>：${esc(near)}</li>`;
    }),
    `        </ul>`,
    `        ${navLinks(lang)}`,
    `        <p>${tx.source}${tx.mrtSource}</p>`,
  ].join('\n');
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: meta.title,
    description: meta.description,
    url: absUrl(tabPath('stations', lang)),
    inLanguage: HTML_LANG[lang],
  };
  return { lang, key: 'stations', path: tabPath('stations', lang), meta, ld, body, inSitemap: true };
}

// ── 輸出 ────────────────────────────────────────────────
const pages: PageSpec[] = LANGS.flatMap((lang) => [
  homePage(lang),
  rulesPage(lang),
  simplePage('report', lang),
  simplePage('contact', lang),
  stationsIndexPage(lang),
  ...areas.map((a) => areaPage(a, lang)),
  ...stationItems.map((x) => stationPage(x, lang)),
]);

// hreflang：同一頁的各語言版本互相標註，x-default 指向中文版
const byKey = new Map<string, PageSpec[]>();
for (const p of pages) byKey.set(p.key, [...(byKey.get(p.key) ?? []), p]);
function alternatesFor(p: PageSpec): string {
  const versions = byKey.get(p.key) ?? [p];
  const links = versions.map(
    (v) => `<link rel="alternate" hreflang="${HTML_LANG[v.lang]}" href="${esc(absUrl(v.path))}" />`,
  );
  const zh = versions.find((v) => v.lang === 'zh');
  if (zh) links.push(`<link rel="alternate" hreflang="x-default" href="${esc(absUrl(zh.path))}" />`);
  return links.join('\n    ');
}

for (const p of pages) writePage(p.path, renderPage(template, p, alternatesFor(p)));

const sitemapPaths = pages.filter((p) => p.inSitemap).map((p) => p.path);
const sitemap =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  sitemapPaths.map((p) => `  <url><loc>${esc(absUrl(p))}</loc></url>`).join('\n') +
  `\n</urlset>\n`;
writeFileSync(join(DIST, 'sitemap.xml'), sitemap, 'utf8');

const perLang = LANGS.map((l) => `${l} ${pages.filter((p) => p.lang === l).length}`).join('、');
console.log(
  `✓ prerender：產生 ${pages.length} 頁（${perLang}；每語言吸菸區 ${areas.length} 頁），sitemap 共 ${sitemapPaths.length} 個網址`,
);
