// 網址 ↔ 分頁對應。每個分頁與每個吸菸區都有自己的網址，
// 讓搜尋引擎能分別收錄，也讓使用者可以直接分享某個地點。

export type Tab = 'find' | 'report' | 'rules' | 'contact';

export interface Route {
  tab: Tab;
  /** /area/<代碼> 指定的吸菸區（見 lib/slug.ts） */
  areaSlug: string | null;
}

export const TAB_PATHS: Record<Tab, string> = {
  find: '/',
  report: '/report',
  rules: '/rules',
  contact: '/contact',
};

export const areaPath = (slug: string) => `/area/${slug}`;

export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  const m = path.match(/^\/area\/([a-z0-9]+)$/);
  if (m) return { tab: 'find', areaSlug: m[1] };
  const tab = (Object.keys(TAB_PATHS) as Tab[]).find((t) => TAB_PATHS[t] === path);
  return { tab: tab ?? 'find', areaSlug: null };
}

/** 只改網址列、不新增瀏覽紀錄（保留 ?query，例如追蹤參數） */
export function replacePath(path: string) {
  if (window.location.pathname !== path) {
    window.history.replaceState(null, '', path + window.location.search);
  }
}
