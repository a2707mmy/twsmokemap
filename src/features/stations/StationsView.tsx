import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import MapView from '../../components/MapView';
import { useGeolocation } from '../../hooks/useGeolocation';
import { hoursText } from '../../i18n/areaText';
import { useLang, useT } from '../../i18n/context';
import type { Dict } from '../../i18n/dict';
import type { Lang } from '../../i18n/lang';
import { TAIPEI_CENTER } from '../../lib/config';
import { fetchAllAreas } from '../../lib/data';
import { formatWalk } from '../../lib/geo';
import { areaPath, stationPath, tabPath } from '../../lib/routes';
import { splitNote, stationMeta } from '../../lib/seo';
import { areaSlug } from '../../lib/slug';
import {
  exitLabel,
  hasStationPage,
  nearbyAreas,
  stationLabel,
  type MrtStation,
  type NearbyArea,
} from '../../lib/stations';
import type { SmokingArea } from '../../lib/types';

interface Props {
  /** /station/<代碼>；null 為車站總覽 */
  stationSlug: string | null;
  /** 站內連結改為前端切換（不重新載入） */
  onNavigate: (path: string) => void;
}

interface StationItem {
  station: MrtStation;
  nearby: NearbyArea<SmokingArea>[];
}

/** 一般左鍵點擊才攔截；按著修飾鍵或中鍵（另開分頁）交給瀏覽器 */
const isPlainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

/** 搜尋用：去空白、臺→台 */
const normalize = (s: string) => s.replace(/\s+/g, '').replace(/臺/g, '台').toLowerCase();
/** 使用者輸入另外去掉結尾的「站／車站／駅」，讓「台北車站」「台北駅」「西門站」都找得到 */
const normalizeQuery = (s: string) => normalize(s).replace(/(車站|站|駅)$/, '');

export default function StationsView({ stationSlug, onNavigate }: Props) {
  const lang = useLang();
  const t = useT();
  const [stations, setStations] = useState<MrtStation[] | null>(null);
  const [areas, setAreas] = useState<SmokingArea[] | null>(null);

  // 車站資料約 50 KB，分開載入（只有進車站頁才下載）
  useEffect(() => {
    let active = true;
    import('../../data/mrtStations.json').then((m) => active && setStations(m.default as MrtStation[]));
    fetchAllAreas(TAIPEI_CENTER)
      .then((a) => active && setAreas(a))
      .catch(() => active && setAreas([]));
    return () => {
      active = false;
    };
  }, []);

  // 只保留附近（步行約 10 分鐘內）有吸菸區的車站
  const items = useMemo<StationItem[] | null>(() => {
    if (!stations || !areas) return null;
    return stations
      .map((station) => ({ station, nearby: nearbyAreas(station, areas) }))
      .filter((x) => hasStationPage(x.nearby));
  }, [stations, areas]);

  const link = (path: string) => ({
    href: path,
    onClick: (e: MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      onNavigate(path);
    },
  });

  if (!items) {
    return <p className="p-6 text-sm text-slate-500">{t.stations.loading}</p>;
  }

  if (stationSlug) {
    const item = items.find((x) => x.station.slug === stationSlug);
    if (!item) {
      return (
        <div className="p-6 text-sm text-slate-600">
          <p>{t.stations.notFound}</p>
          <a className="mt-3 inline-block text-brand-700 underline" {...link(tabPath('stations', lang))}>
            {t.stations.back}
          </a>
        </div>
      );
    }
    return <StationDetail item={item} lang={lang} t={t} link={link} onNavigate={onNavigate} />;
  }

  return <StationIndex items={items} lang={lang} t={t} link={link} />;
}

type LinkProps = (path: string) => {
  href: string;
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void;
};

// ── 車站總覽：搜尋站名 ─────────────────────────────────────
function StationIndex({ items, lang, t, link }: { items: StationItem[]; lang: Lang; t: Dict; link: LinkProps }) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const key = normalizeQuery(q);
    return key ? items.filter((x) => normalize(x.station.name).includes(key)) : items;
  }, [items, q]);

  return (
    <div className="mx-auto h-full max-w-2xl overflow-y-auto px-4 py-6">
      <h2 className="text-xl font-bold text-slate-900">{t.stations.indexTitle}</h2>
      <p className="mt-1 text-sm text-slate-500">{t.stations.indexIntro(items.length)}</p>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.stations.search}
        aria-label={t.stations.searchLabel}
        className="mt-4 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      />
      {shown.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-500">{t.stations.noMatch}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {shown.map(({ station, nearby }) => (
            <li key={station.slug}>
              <a
                {...link(stationPath(station.slug, lang))}
                className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50"
              >
                <span className="text-xl" aria-hidden>
                  🚇
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-900">{stationLabel(station.name, lang)}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {/* 步行時間放前面：名稱太長被截斷時仍看得到 */}
                    {t.stations.nearest}
                    {formatWalk(nearby[0].distance, lang)}：{nearby[0].area.name}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                  {t.stations.countNearby(nearby.length)}
                </span>
                <span className="text-slate-300" aria-hidden>
                  ›
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── 單一車站：附近吸菸區清單 + 地圖 ─────────────────────────────
function StationDetail({
  item,
  lang,
  t,
  link,
  onNavigate,
}: {
  item: StationItem;
  lang: Lang;
  t: Dict;
  link: LinkProps;
  onNavigate: (path: string) => void;
}) {
  const { station, nearby } = item;
  const label = stationLabel(station.name, lang);
  // 已定位過就顯示藍點（不在這頁主動要求定位）
  const { userLocation, accuracy } = useGeolocation(lang);

  useEffect(() => {
    document.title = stationMeta(station, nearby, lang).title;
  }, [station, nearby, lang]);

  const areas = nearby.map((n) => n.area);
  const openArea = (a: SmokingArea) => onNavigate(areaPath(areaSlug(a.name), lang));

  return (
    <div className="flex h-full flex-col sm:flex-row">
      {/* 清單（手機在地圖下方、桌機在左側） */}
      <section className="order-2 flex min-h-0 flex-1 flex-col border-t border-slate-200 sm:order-1 sm:w-96 sm:flex-none sm:border-r sm:border-t-0">
        <header className="border-b border-slate-100 p-4">
          <a className="text-xs text-brand-700 hover:underline" {...link(tabPath('stations', lang))}>
            {t.stations.back}
          </a>
          <h2 className="mt-1 text-lg font-bold text-slate-900">{t.stations.heading(label)}</h2>
          <p className="mt-1 text-xs text-slate-500">{t.stations.note}</p>
        </header>
        <ol className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
          {nearby.map(({ area, distance, exit }) => {
            const { hours } = splitNote(area);
            return (
              <li key={area.id}>
                <a
                  {...link(areaPath(areaSlug(area.name), lang))}
                  className="flex flex-col gap-0.5 px-4 py-3 transition hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-900">{area.name}</span>
                  <span className="text-sm font-medium text-brand-700">
                    🚇 {exitLabel(exit?.code ?? '', lang)} · {formatWalk(distance, lang)}
                  </span>
                  <span className="text-xs text-slate-500">
                    {area.address}
                    {hours && ` · ${hoursText(hours, lang)}`}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 地圖：以車站為中心 */}
      <div className="relative order-1 min-h-[40vh] flex-1 sm:order-2">
        <MapView
          center={{ lat: station.lat, lng: station.lng }}
          areas={areas}
          onSelectArea={(id) => {
            const a = areas.find((x) => x.id === id);
            if (a) openArea(a);
          }}
          userLocation={userLocation}
          userAccuracy={accuracy}
          landmark={{ lat: station.lat, lng: station.lng, label }}
        />
      </div>
    </div>
  );
}
