import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { LangContext } from './i18n/context';
import { DICT } from './i18n/dict';
import { HTML_LANG, LANGS, type Lang } from './i18n/lang';
import { HAS_GOOGLE_MAPS, HAS_SUPABASE } from './lib/config';
import { areaPath, parseRoute, stationPath, tabPath, type Route, type Tab } from './lib/routes';
import { HOME_META, PAGE_META } from './lib/seo';
import FindView from './features/find/FindView';
import ReportView from './features/report/ReportView';
import RulesView from './features/rules/RulesView';
import ContactView from './features/contact/ContactView';
import StationsView from './features/stations/StationsView';

/** 主要功能：常駐在頁首 */
const PRIMARY: Tab[] = ['find', 'stations', 'report'];
/** 次要頁面：收在選單裡，需要的人再展開 */
const SECONDARY: { key: Tab; icon: string }[] = [
  { key: 'rules', icon: '📋' },
  { key: 'contact', icon: '💬' },
];

/** 同一頁的另一個語言版本（吸菸區頁 → 同一個吸菸區；車站頁 → 同一個車站） */
function pathInLang(pathname: string, lang: Lang): string {
  return routePath(parseRoute(pathname), lang);
}
function routePath(r: Route, lang: Lang): string {
  if (r.areaSlug) return areaPath(r.areaSlug, lang);
  if (r.stationSlug) return stationPath(r.stationSlug, lang);
  return tabPath(r.tab, lang);
}

/** 齒輪圖示（選單按鈕）：8 齒，中間鏤空 */
const GEAR_PATH = (() => {
  const teeth = 8;
  const [cx, cy, rOut, rIn, rHole] = [12, 12, 10, 7.4, 3.3];
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    // 每齒：內緣 → 齒頂兩點 → 內緣（齒頂略窄，呈梯形）
    for (const [f, r] of [
      [0, rIn],
      [0.16, rOut],
      [0.34, rOut],
      [0.5, rIn],
    ] as const) {
      const ang = a + f * step;
      pts.push(`${(cx + r * Math.cos(ang)).toFixed(2)},${(cy + r * Math.sin(ang)).toFixed(2)}`);
    }
  }
  const hole = `M${cx + rHole},${cy} a${rHole},${rHole} 0 1,0 ${-2 * rHole},0 a${rHole},${rHole} 0 1,0 ${2 * rHole},0 Z`;
  return `M${pts.join(' L')} Z ${hole}`;
})();

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path d={GEAR_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

/** 一般左鍵點擊才攔截；按著修飾鍵或中鍵（另開分頁）交給瀏覽器 */
const isPlainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { tab, lang } = route;
  const t = DICT[lang];
  const otherLangs = LANGS.filter((l) => l !== lang);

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
    if (route.areaSlug || route.stationSlug) return;
    document.title =
      route.tab === 'find' ? HOME_META[route.lang].title : PAGE_META[route.lang][route.tab].title;
  }, [route]);

  // 選單：點選單外面或按 Esc 關閉
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // 分頁是真正的連結（搜尋引擎可循連結找到各頁），點擊時改為前端切換、不重新載入
  const go = (e: MouseEvent<HTMLAnchorElement>, next: Tab) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    setMenuOpen(false);
    if (next === tab) return;
    window.history.pushState(null, '', tabPath(next, lang));
    setRoute({ lang, tab: next, areaSlug: null, stationSlug: null });
  };

  // 切換語言：整頁載入另一語言的同一頁（Google 地圖的語言只能在載入時決定）。
  // 選取吸菸區時網址會被 FindView 即時改寫，所以點擊當下再依實際網址計算。
  const switchLang = (e: MouseEvent<HTMLAnchorElement>, to: Lang) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    window.location.href = pathInLang(window.location.pathname, to);
  };

  // 站內切換頁面（車站頁、吸菸區卡片上的捷運站連結）
  const navigate = (path: string) => {
    window.history.pushState(null, '', path);
    setRoute(parseRoute(path));
  };

  const inMenu = tab === 'rules' || tab === 'contact';

  return (
    <LangContext.Provider value={lang}>
      <div className="flex h-full flex-col">
        {/* 頂部標題列：主要功能常駐，其餘收進選單（手機不再有底部導覽列，地圖空間更大） */}
        <header className="relative z-50 flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 shadow-sm sm:px-4 sm:py-3">
          <span className="text-2xl" aria-hidden>
            🚬
          </span>
          {/* 手機只留圖示以騰出空間；站名仍保留給螢幕閱讀器（選單內也會顯示） */}
          <div className="sr-only leading-tight sm:not-sr-only">
            <h1 className="text-base font-bold text-slate-900">{t.siteName}</h1>
            <p className="text-xs text-slate-500">{t.tagline}</p>
          </div>

          <nav
            aria-label={t.menu.primaryNav}
            className="mx-auto flex rounded-full bg-slate-100 p-1 sm:mx-0 sm:ml-auto"
          >
            {PRIMARY.map((key) => (
              <a
                key={key}
                href={tabPath(key, lang)}
                onClick={(e) => go(e, key)}
                aria-current={tab === key ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium transition sm:px-4 sm:text-sm ${
                  tab === key
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.tabs[key]}
              </a>
            ))}
          </nav>

          {/* 選單：吸菸規則、聯繫開發者、語言切換 */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={t.menu.button}
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              className={`flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-slate-100 ${
                inMenu ? 'bg-brand-50 text-brand-700' : 'text-slate-600'
              }`}
            >
              <GearIcon />
            </button>
            {/* 選單內容一律輸出在頁面上（關閉時隱藏），搜尋引擎仍能循連結找到各頁 */}
            <div
              id="site-menu"
              className={`absolute right-0 top-11 w-56 overflow-hidden rounded-2xl bg-white py-1 text-sm shadow-xl ring-1 ring-slate-200 ${
                menuOpen ? '' : 'hidden'
              }`}
            >
              <div className="border-b border-slate-100 px-4 py-2 sm:hidden">
                <p className="font-bold text-slate-900">{t.siteName}</p>
                <p className="text-xs text-slate-500">{t.tagline}</p>
              </div>
              {SECONDARY.map(({ key, icon }) => (
                <a
                  key={key}
                  href={tabPath(key, lang)}
                  onClick={(e) => go(e, key)}
                  aria-current={tab === key ? 'page' : undefined}
                  className={`flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50 ${
                    tab === key ? 'font-semibold text-brand-700' : 'text-slate-700'
                  }`}
                >
                  <span aria-hidden>{icon}</span>
                  {t.tabs[key]}
                </a>
              ))}
              <div className="border-t border-slate-100 py-1">
                {otherLangs.map((l) => (
                  <a
                    key={l}
                    href={routePath(route, l)}
                    onClick={(e) => switchLang(e, l)}
                    hrefLang={HTML_LANG[l]}
                    lang={HTML_LANG[l]}
                    className="flex items-center gap-2 px-4 py-2.5 text-slate-700 hover:bg-slate-50"
                  >
                    <span aria-hidden>🌐</span>
                    {DICT[l].langName}
                  </a>
                ))}
              </div>
            </div>
          </div>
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

        {/* 內容區（pb-safe：手機沒有底部導覽列了，避開 iPhone 底部的 Home 條） */}
        <main className="relative flex-1 overflow-hidden pb-safe">
          {tab === 'find' && <FindView focusSlug={route.areaSlug} onNavigate={navigate} />}
          {tab === 'report' && <ReportView />}
          {tab === 'rules' && <RulesView />}
          {tab === 'contact' && <ContactView />}
          {tab === 'stations' && (
            <StationsView
              stationSlug={route.stationSlug}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>
    </LangContext.Provider>
  );
}
