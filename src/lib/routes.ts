// 網址 ↔ 語言／分頁對應。每個分頁與每個吸菸區都有自己的網址，
// 讓搜尋引擎能分別收錄，也讓使用者可以直接分享某個地點。
// 中文網址無前綴（/rules），日文版加 /ja 前綴（/ja/rules），韓文版加 /ko 前綴（/ko/rules）。

import { LANG_PREFIX, LANGS, type Lang } from '../i18n/lang';

export type Tab = 'find' | 'report' | 'rules' | 'contact' | 'stations';

export interface Route {
  lang: Lang;
  tab: Tab;
  /** /area/<代碼> 指定的吸菸區（見 lib/slug.ts） */
  areaSlug: string | null;
  /** /station/<代碼> 指定的捷運站（tab 為 stations；null 表示車站總覽） */
  stationSlug: string | null;
}

/** 不含語言前綴的分頁路徑 */
export const TAB_PATHS: Record<Tab, string> = {
  find: '/',
  report: '/report',
  rules: '/rules',
  contact: '/contact',
  stations: '/stations',
};

/** 加上語言前綴：('/', 'ja') → '/ja'、('/rules', 'ja') → '/ja/rules' */
export const withLang = (path: string, lang: Lang): string =>
  lang === 'zh' ? path : path === '/' ? LANG_PREFIX[lang] : LANG_PREFIX[lang] + path;

export const tabPath = (tab: Tab, lang: Lang = 'zh') => withLang(TAB_PATHS[tab], lang);

export const areaPath = (slug: string, lang: Lang = 'zh') => withLang(`/area/${slug}`, lang);

export const stationPath = (slug: string, lang: Lang = 'zh') => withLang(`/station/${slug}`, lang);

export function parseRoute(pathname: string): Route {
  let path = pathname.replace(/\/+$/, '') || '/';
  let lang: Lang = 'zh';
  for (const l of LANGS) {
    const prefix = LANG_PREFIX[l];
    if (prefix && (path === prefix || path.startsWith(prefix + '/'))) {
      lang = l;
      path = path.slice(prefix.length) || '/';
      break;
    }
  }
  const m = path.match(/^\/area\/([a-z0-9]+)$/);
  if (m) return { lang, tab: 'find', areaSlug: m[1], stationSlug: null };
  const st = path.match(/^\/station\/([a-z0-9]+)$/);
  if (st) return { lang, tab: 'stations', areaSlug: null, stationSlug: st[1] };
  const tab = (Object.keys(TAB_PATHS) as Tab[]).find((t) => TAB_PATHS[t] === path);
  return { lang, tab: tab ?? 'find', areaSlug: null, stationSlug: null };
}

/** 只改網址列、不新增瀏覽紀錄（保留 ?query，例如追蹤參數） */
export function replacePath(path: string) {
  if (window.location.pathname !== path) {
    window.history.replaceState(null, '', path + window.location.search);
  }
}
