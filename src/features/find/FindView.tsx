import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import MapView from '../../components/MapView';
import LocationGuide from '../../components/LocationGuide';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useLang, useT } from '../../i18n/context';
import type { Dict } from '../../i18n/dict';
import { fetchAllAreas } from '../../lib/data';
import { distanceMeters, formatWalk } from '../../lib/geo';
import { areaPath, replacePath, tabPath } from '../../lib/routes';
import { areaMeta, HOME_META } from '../../lib/seo';
import { areaSlug } from '../../lib/slug';
import type { Bounds, SmokingArea } from '../../lib/types';
import AreaList from './AreaList';
import AreaDetail from './AreaDetail';

/** 某點是否落在地圖目前可視範圍內 */
function inBounds(a: SmokingArea, b: Bounds): boolean {
  return a.lat <= b.north && a.lat >= b.south && a.lng <= b.east && a.lng >= b.west;
}

interface FindViewProps {
  /** 從 /area/<代碼> 進來時指定要顯示的吸菸區 */
  focusSlug?: string | null;
  /** 站內切換頁面（例：吸菸區卡片上的捷運站連結） */
  onNavigate?: (path: string) => void;
}

export default function FindView({ focusSlug = null, onNavigate }: FindViewProps) {
  const lang = useLang();
  const t = useT();
  const { center, userLocation, accuracy, status, message, locateTick, locate, autoLocate, setCenter } =
    useGeolocation(lang);
  const [guideOpen, setGuideOpen] = useState(false);
  const [allAreas, setAllAreas] = useState<SmokingArea[]>([]);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false); // 手機底部清單是否展開
  // 網址指定的吸菸區：資料載入後套用一次（套用前為代碼，之後為 null）
  const pendingFocus = useRef<string | null>(focusSlug);
  // 套用指定地點時遞增，讓地圖平移過去（與定位成功的平移共用同一機制）
  const [focusTick, setFocusTick] = useState(0);

  // 一般進站：自動定位。從吸菸區網址進來：先顯示該地點、不自動定位，
  // 避免地圖被拉回使用者位置、或定位引導卡蓋住地點資訊（使用者仍可按 📍 定位）
  useEffect(() => {
    if (pendingFocus.current) return;
    autoLocate();
  }, [autoLocate]);

  // 需要詢問或被拒絕時顯示定位引導
  useEffect(() => {
    if (status === 'prompt' || status === 'denied') setGuideOpen(true);
    if (status === 'granted') setGuideOpen(false);
  }, [status]);

  // 載入全部吸菸區（依距離排序）；之後由地圖視野決定顯示哪些
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAllAreas(center)
      .then((data) => active && setAllAreas(data))
      .catch(() => active && setAllAreas([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [center]);

  // 套用網址指定的吸菸區：選取它並把地圖移過去。
  // 找不到（名稱已變更、或資料載入失敗得到空清單）就回首頁網址並照常定位，不讓指定狀態卡住。
  useEffect(() => {
    const slug = pendingFocus.current;
    if (!slug || loading) return;
    pendingFocus.current = null;
    const target = allAreas.find((a) => areaSlug(a.name) === slug);
    if (!target) {
      replacePath(tabPath('find', lang));
      autoLocate();
      return;
    }
    setSelectedId(target.id);
    setCenter({ lat: target.lat, lng: target.lng });
    setFocusTick((t) => t + 1);
  }, [allAreas, loading, autoLocate, setCenter, lang]);

  // 選取的吸菸區反映在網址與分頁標題：方便分享，搜尋引擎渲染時也拿到對應的標題
  useEffect(() => {
    if (pendingFocus.current) return; // 指定地點尚未套用前，不覆寫網址
    const area = selectedId ? allAreas.find((a) => a.id === selectedId) : null;
    if (area) {
      replacePath(areaPath(areaSlug(area.name), lang));
      document.title = areaMeta(area, lang).title;
    } else if (!selectedId) {
      replacePath(tabPath('find', lang));
      document.title = HOME_META[lang].title;
    }
  }, [selectedId, allAreas, lang]);

  // 步行距離一律從「使用者位置」計算（資料庫回傳的距離是從地圖中心算的，
  // 地圖移到某個吸菸區時就不是使用者的步行距離）；尚未定位則不顯示步行時間。
  const withDistance = useMemo(
    () =>
      allAreas.map((a) => ({
        ...a,
        distance_m: userLocation ? distanceMeters(userLocation, a) : undefined,
      })),
    [allAreas, userLocation],
  );

  // 顯示：目前地圖視野內的吸菸點（視野未知前先全部顯示），已定位時依距離排序
  const visible = useMemo(() => {
    const inView = withDistance.filter((a) => !bounds || inBounds(a, bounds));
    return userLocation
      ? inView.sort((x, y) => (x.distance_m ?? 0) - (y.distance_m ?? 0))
      : inView;
  }, [withDistance, bounds, userLocation]);

  // 最近的吸菸區（全部資料中，不限目前地圖視野）
  const nearest = useMemo(() => {
    if (!userLocation) return null;
    let best: (typeof withDistance)[number] | null = null;
    for (const a of withDistance) {
      if (best === null || (a.distance_m ?? Infinity) < (best.distance_m ?? Infinity)) best = a;
    }
    return best;
  }, [withDistance, userLocation]);

  // 從全部資料找（不限視野）：選了視野外的地點，地圖平移完成前詳情卡也能先出現
  const selected = withDistance.find((a) => a.id === selectedId) ?? null;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSheetOpen(false);
  };

  /** 選取並把地圖移到該地點（用於「最近的吸菸區」，它可能在目前視野外） */
  const focusArea = (a: SmokingArea) => {
    handleSelect(a.id);
    setCenter({ lat: a.lat, lng: a.lng });
    setFocusTick((n) => n + 1);
  };

  const panelProps = {
    status,
    message,
    locate,
    count: visible.length,
    areas: visible,
    selectedId,
    onSelect: handleSelect,
    loading,
    t,
  };

  const nearestCard = nearest && (
    <NearestCard area={nearest} label={t.find.nearest} onClick={() => focusArea(nearest)} />
  );

  return (
    <div className="relative flex h-full">
      {/* 桌機：左側欄 */}
      <aside className="hidden border-r border-slate-200 sm:flex sm:w-96 sm:flex-col">
        <AreaPanel {...panelProps} top={nearestCard && <div className="p-3 pb-0">{nearestCard}</div>} />
      </aside>

      {/* 地圖（手機填滿、桌機佔右側） */}
      <div className="relative flex-1">
        <MapView
          center={center}
          areas={visible}
          selectedId={selectedId}
          onSelectArea={handleSelect}
          onBoundsChange={setBounds}
          recenterKey={locateTick + focusTick}
          userLocation={userLocation}
          userAccuracy={accuracy}
        />

        {/* 手機：定位狀態提示（不論底部清單是否展開都看得到） */}
        {guideOpen && (
          <LocationGuide status={status} onLocate={locate} onDismiss={() => setGuideOpen(false)} />
        )}

        {!guideOpen &&
          (status === 'locating' ||
          ((status === 'denied' || status === 'unavailable') && message)) && (
          <div className="absolute left-1/2 top-3 z-30 max-w-[64%] -translate-x-1/2 rounded-full bg-slate-900/85 px-4 py-2 text-center text-xs leading-snug text-white shadow-lg sm:hidden">
            {status === 'locating' ? t.find.locatingToast : message}
          </div>
        )}

        {/* 手機：浮動「我的位置」按鈕（置右上，避開地圖縮放控制） */}
        <button
          onClick={locate}
          aria-label={t.find.locateAria}
          className="absolute right-3 top-3 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl shadow-lg ring-1 ring-slate-200 active:scale-95 disabled:opacity-60 sm:hidden"
          disabled={status === 'locating'}
        >
          {status === 'locating' ? '⏳' : '📍'}
        </button>

        {/* 詳情卡 */}
        {/* key：換地點時重設詳情卡的狀態（投票等） */}
        {selected && (
          <AreaDetail key={selected.id} area={selected} onClose={() => setSelectedId(null)} onNavigate={onNavigate} />
        )}

        {/* 手機：底部可展開清單（選到地點顯示詳情時隱藏） */}
        {!selected && (
          <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl sm:hidden">
            {/* 一打開就看到最近的吸菸區（已定位時） */}
            {nearestCard && <div className="px-3 pt-3">{nearestCard}</div>}
            <button
              onClick={() => setSheetOpen((v) => !v)}
              className="flex w-full flex-col items-center gap-1 px-4 pt-2 pb-1"
              aria-expanded={sheetOpen}
            >
              <span className="h-1 w-10 rounded-full bg-slate-300" aria-hidden />
              <span className="flex w-full items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  {t.find.sheetCount(visible.length)}
                </span>
                <span
                  className={`text-slate-400 transition-transform ${sheetOpen ? 'rotate-180' : ''}`}
                  aria-hidden
                >
                  ⌃
                </span>
              </span>
            </button>
            {sheetOpen && (
              <div className="flex max-h-[55vh] flex-col">
                <AreaPanel {...panelProps} hideCount />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── 控制列 + 篩選 + 清單（桌機側欄與手機底部共用） ──────────────
interface AreaPanelProps {
  status: string;
  message: string | null;
  locate: () => void;
  count: number;
  areas: SmokingArea[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  hideCount?: boolean;
  t: Dict;
  /** 控制列下方的額外內容（桌機：最近的吸菸區） */
  top?: ReactNode;
}

function AreaPanel(p: AreaPanelProps) {
  return (
    <>
      {/* 控制列 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <button
          onClick={p.locate}
          className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
        >
          {p.status === 'locating' ? p.t.find.locating : p.t.find.myLocation}
        </button>
        <span className="ml-auto text-xs text-slate-400">{p.t.find.moveHint}</span>
      </div>
      {p.top}

      {(p.status === 'denied' || p.status === 'unavailable') && p.message && (
        <p className="bg-amber-50 px-3 py-2 text-xs text-amber-700">{p.message}</p>
      )}

      {/* 清單 */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!p.hideCount && (
          <p className="px-4 pt-3 text-xs text-slate-400">{p.t.find.countInView(p.count)}</p>
        )}
        <AreaList
          areas={p.areas}
          selectedId={p.selectedId}
          onSelect={p.onSelect}
          loading={p.loading}
        />
      </div>
    </>
  );
}

// ── 最近的吸菸區（一打開就看到，點一下看詳情、導航） ──────────────
function NearestCard({
  area,
  label,
  onClick,
}: {
  area: SmokingArea;
  label: string;
  onClick: () => void;
}) {
  const lang = useLang();
  const walk = typeof area.distance_m === 'number' ? formatWalk(area.distance_m, lang) : '';
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="nearest-area"
      className="flex w-full items-center gap-3 rounded-xl bg-brand-50 px-3 py-2.5 text-left ring-1 ring-brand-100 transition hover:bg-brand-100"
    >
      <span className="text-xl" aria-hidden>
        📍
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-brand-700">{label}</span>
        <span className="block truncate font-semibold text-slate-900">{area.name}</span>
      </span>
      {walk && <span className="shrink-0 text-sm font-semibold text-brand-700">{walk}</span>}
      <span className="text-slate-400" aria-hidden>
        ›
      </span>
    </button>
  );
}
