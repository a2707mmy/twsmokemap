// 網址 ↔ 語言／分頁對應。每個分頁與每個吸菸區都有自己的網址，
// 讓搜尋引擎能分別收錄，也讓使用者可以直接分享某個地點。
// 中文網址無前綴（/rules），日文版加 /ja 前綴（/ja/rules）。

import { LANG_PREFIX, type Lang } from '../i18n/lang';

export type Tab = 'find' | 'report' | 'rules' | 'contact';

export interface Route {
  lang: Lang;
  tab: Tab;
  /** /area/<代碼> 指定的吸菸區（見 lib/slug.ts） */
  areaSlug: string | null;
}

/** 不含語言前綴的分頁路徑 */
export const TAB_PATHS: Record<Tab, string> = {
  find: '/',
  report: '/report',
  rules: '/rules',
  contact: '/contact',
};

/** 加上語言前綴：('/', 'ja') → '/ja'、('/rules', 'ja') → '/ja/rules' */
export const withLang = (path: string, lang: Lang): string =>
  lang === 'zh' ? path : path === '/' ? LANG_PREFIX[lang] : LANG_PREFIX[lang] + path;

export const tabPath = (tab: Tab, lang: Lang = 'zh') => withLang(TAB_PATHS[tab], lang);

export const areaPath = (slug: string, lang: Lang = 'zh') => withLang(`/area/${slug}`, lang);

export function parseRoute(pathname: string): Route {
  let path = pathname.replace(/\/+$/, '') || '/';
  let lang: Lang = 'zh';
  if (path === '/ja' || path.startsWith('/ja/')) {
    lang = 'ja';
    path = path.slice(3) || '/';
  }
  const m = path.match(/^\/area\/([a-z0-9]+)$/);
  if (m) return { lang, tab: 'find', areaSlug: m[1] };
  const tab = (Object.keys(TAB_PATHS) as Tab[]).find((t) => TAB_PATHS[t] === path);
  return { lang, tab: tab ?? 'find', areaSlug: null };
}

/** 只改網址列、不新增瀏覽紀錄（保留 ?query，例如追蹤參數） */
export function replacePath(path: string) {
  if (window.location.pathname !== path) {
    window.history.replaceState(null, '', path + window.location.search);
  }
}
