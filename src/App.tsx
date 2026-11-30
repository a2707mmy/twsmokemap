import { useEffect, useState, type MouseEvent } from 'react';
import { LangContext } from './i18n/context';
import { DICT } from './i18n/dict';
import { HTML_LANG, type Lang } from './i18n/lang';
import { HAS_GOOGLE_MAPS, HAS_SUPABASE } from './lib/config';
import { areaPath, parseRoute, tabPath, type Route, type Tab } from './lib/routes';
import { HOME_META, PAGE_META } from './lib/seo';
import FindView from './features/find/FindView';
import ReportView from './features/report/ReportView';
import RulesView from './features/rules/RulesView';
import ContactView from './features/contact/ContactView';

const TABS: { key: Tab; icon: string }[] = [
  { key: 'find', icon: '🚬' },
  { key: 'report', icon: '💨' },
  { key: 'rules', icon: '📋' },
  { key: 'contact', icon: '💬' },
];

/** 同一頁的另一個語言版本（吸菸區頁 → 同一個吸菸區） */
function pathInLang(pathname: string, lang: Lang): string {
  const r = parseRoute(pathname);
  return r.areaSlug ? areaPath(r.areaSlug, lang) : tabPath(r.tab, lang);
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const { tab, lang } = route;
  const t = DICT[lang];
  const otherLang: Lang = lang === 'zh' ? 'ja' : 'zh';

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
  }, [lang]);

  // 瀏覽器上一頁 / 下一頁
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 分頁標題（吸菸區頁的標題由 FindView 依選取的地點設定）
  useEffect(() => {
    if (route.areaSlug) return;
    document.title =
      route.tab === 'find' ? HOME_META[route.lang].title : PAGE_META[route.lang][route.tab].title;
  }, [route]);

  // 分頁是真正的連結（搜尋引擎可循連結找到各頁），點擊時改為前端切換、不重新載入
  const go = (e: MouseEvent<HTMLAnchorElement>, next: Tab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // 保留「另開分頁」
    e.preventDefault();
    if (next === tab) return;
    window.history.pushState(null, '', tabPath(next, lang));
    setRoute({ lang, tab: next, areaSlug: null });
  };

  // 切換語言：整頁載入另一語言的同一頁（Google 地圖的語言只能在載入時決定）。
  // 選取吸菸區時網址會被 FindView 即時改寫，所以點擊當下再依實際網址計算。
  const switchLang = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.location.href = pathInLang(window.location.pathname, otherLang);
  };

  return (
    <LangContext.Provider value={lang}>
      <div className="flex h-full flex-col">
        {/* 頂部標題列 */}
        <header className="z-20 flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
          <span className="text-2xl" aria-hidden>
            🚬
          </span>
          <div className="leading-tight">
            <h1 className="text-base font-bold text-slate-900">{t.siteName}</h1>
            <p className="text-xs text-slate-500">{t.tagline}</p>
          </div>

          {/* 桌機：右側分頁 */}
          <nav className="ml-auto hidden gap-1 sm:flex">
            {TABS.map(({ key, icon }) => (
              <a
                key={key}
                href={tabPath(key, lang)}
                onClick={(e) => go(e, key)}
                aria-current={tab === key ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  tab === key ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="mr-1" aria-hidden>
                  {icon}
                </span>
                {t.tabs[key]}
              </a>
            ))}
          </nav>

          {/* 語言切換（手機、桌機皆顯示） */}
          <a
            href={route.areaSlug ? areaPath(route.areaSlug, otherLang) : tabPath(tab, otherLang)}
            onClick={switchLang}
            hrefLang={HTML_LANG[otherLang]}
            lang={HTML_LANG[otherLang]}
            className="ml-auto shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:ml-2"
          >
            {DICT[otherLang].langName}
          </a>
        </header>

        {/* 設定提示橫幅（金鑰未設定時） */}
        {(!HAS_GOOGLE_MAPS || !HAS_SUPABASE) && (
          <div className="bg-amber-50 px-4 py-2 text-xs text-amber-800">
            {t.demo.lead}
            <strong>{t.demo.mode}</strong>：{!HAS_GOOGLE_MAPS && t.demo.noMaps}
            {!HAS_SUPABASE && t.demo.noDb}
            {t.demo.tail}
          </div>
        )}

        {/* 內容區 */}
        <main className="relative flex-1 overflow-hidden">
          {tab === 'find' && <FindView focusSlug={route.areaSlug} />}
          {tab === 'report' && <ReportView />}
          {tab === 'rules' && <RulesView />}
          {tab === 'contact' && <ContactView />}
        </main>

        {/* 手機：底部導覽 */}
        <nav className="z-20 grid grid-cols-4 border-t border-slate-200 bg-white pb-safe sm:hidden">
          {TABS.map(({ key, icon }) => (
            <a
              key={key}
              href={tabPath(key, lang)}
              onClick={(e) => go(e, key)}
              aria-current={tab === key ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium transition ${
                tab === key ? 'text-brand-700' : 'text-slate-500'
              }`}
            >
              <span className="text-xl" aria-hidden>
                {icon}
              </span>
              {t.tabs[key]}
            </a>
          ))}
        </nav>
      </div>
    </LangContext.Provider>
  );
}
