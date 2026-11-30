import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { Dict } from '../../i18n/dict';
import type { Lang } from '../../i18n/lang';
import { distanceMeters } from '../../lib/geo';
import { linesByStation, MRT_LINES, resolveStation } from '../../lib/mrtLines';
import { stationPath } from '../../lib/routes';
import type { MrtStation, NearbyArea } from '../../lib/stations';
import type { SmokingArea } from '../../lib/types';

interface Props {
  stations: MrtStation[];
  /** 有車站頁的車站（slug → 附近吸菸區） */
  withPage: Map<string, NearbyArea<SmokingArea>[]>;
  areas: SmokingArea[];
  lang: Lang;
  t: Dict;
  onNavigate: (path: string) => void;
}

// ── 版面：以台北車站為中心的「魚眼」投影 ─────────────────────
// 用真實座標保留相對位置，但距離取 r^P：市中心（車站密集）放大、郊區壓縮，
// 效果接近官方簡化路線圖，又不必逐站手排。
const FISHEYE = 0.6;
/** 投影後 1 單位對應的像素 */
const UNIT = 185;
const PAD = 90;
const ZOOMS = [0.5, 0.7, 0.85, 1, 1.3, 1.7];
const FONT = 13;

type Anchor = 'start' | 'middle' | 'end';
type Baseline = 'central' | 'auto' | 'hanging';
interface LabelPlace {
  x: number;
  y: number;
  anchor: Anchor;
  baseline: Baseline;
}
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 估算文字寬度：中日文字約一個字高，英數約 0.6 */
const textWidth = (s: string) =>
  [...s].reduce((w, ch) => w + (/[\u0000-ÿ]/.test(ch) ? FONT * 0.62 : FONT), 0) + 4;

function labelBox(p: LabelPlace, w: number): Box {
  const x0 = p.anchor === 'start' ? p.x : p.anchor === 'end' ? p.x - w : p.x - w / 2;
  const h = FONT + 3;
  const y0 = p.baseline === 'central' ? p.y - h / 2 : p.baseline === 'hanging' ? p.y : p.y - h * 0.85;
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** 路線圖上的站名：去掉「站」（台北車站保留全名；日文為「台北駅」） */
function mapLabel(name: string, lang: Lang): string {
  if (name === '台北車站') return lang === 'ja' ? '台北駅' : '台北車站';
  return name.replace(/站$/, '');
}

/** 搜尋用：去空白、臺→台 */
const normalize = (s: string) => s.replace(/\s+/g, '').replace(/臺/g, '台').toLowerCase();
/** 使用者輸入另外去掉結尾的「站／車站／駅」 */
const normalizeQuery = (s: string) => normalize(s).replace(/(車站|站|駅)$/, '');

const isPlainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

interface Pt {
  x: number;
  y: number;
}

export default function MrtMap({ stations, withPage, areas, lang, t, onNavigate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [zoomIdx, setZoomIdx] = useState(2);
  const zoom = ZOOMS[zoomIdx];
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState('');

  // ── 投影與畫布大小 ──
  const layout = useMemo(() => {
    const center = stations.find((s) => s.name === '台北車站') ?? stations[0];
    const cosLat = Math.cos((center.lat * Math.PI) / 180);
    const raw = new Map<string, Pt>();
    for (const s of stations) {
      const dx = (s.lng - center.lng) * 111.32 * cosLat;
      const dy = (center.lat - s.lat) * 110.57;
      const r = Math.hypot(dx, dy);
      const k = r === 0 ? 0 : r ** FISHEYE / r;
      raw.set(s.slug, { x: dx * k * UNIT, y: dy * k * UNIT });
    }
    const xs = [...raw.values()].map((p) => p.x);
    const ys = [...raw.values()].map((p) => p.y);
    const minX = Math.min(...xs) - PAD;
    const minY = Math.min(...ys) - PAD;
    const pos = new Map<string, Pt>();
    raw.forEach((p, k) => pos.set(k, { x: p.x - minX, y: p.y - minY }));
    return {
      pos,
      width: Math.max(...xs) - minX + PAD,
      height: Math.max(...ys) - minY + PAD,
      centerSlug: center.slug,
    };
  }, [stations]);

  // ── 路線折線與站名擺放方向 ──
  const { polylines, labelDir } = useMemo(() => {
    const polylines: { id: string; color: string; points: string }[] = [];
    const neighbors = new Map<string, Pt[]>();
    for (const line of MRT_LINES) {
      line.segments.forEach((seg, i) => {
        const pts = seg
          .map((key) => resolveStation(key, stations))
          .filter((s): s is MrtStation => !!s)
          .map((s) => ({ slug: s.slug, p: layout.pos.get(s.slug)! }));
        polylines.push({
          id: `${line.id}-${i}`,
          color: line.color,
          points: pts.map(({ p }) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
        });
        pts.forEach(({ slug }, j) => {
          const list = neighbors.get(slug) ?? [];
          if (j > 0) list.push(pts[j - 1].p);
          if (j < pts.length - 1) list.push(pts[j + 1].p);
          neighbors.set(slug, list);
        });
      });
    }
    // 站名放在路線的垂直方向（線往哪走，字就放旁邊），盡量不壓到線
    const labelDir = new Map<string, Pt>();
    neighbors.forEach((list, slug) => {
      const p = layout.pos.get(slug)!;
      let dx = 0;
      let dy = 0;
      for (const n of list) {
        const len = Math.hypot(n.x - p.x, n.y - p.y) || 1;
        // 同一方向累加（把指向「後方」的向量翻轉），得到線的走向
        const ux = (n.x - p.x) / len;
        const uy = (n.y - p.y) / len;
        if (ux * dx + uy * dy < 0) {
          dx -= ux;
          dy -= uy;
        } else {
          dx += ux;
          dy += uy;
        }
      }
      let nx = -dy;
      let ny = dx;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      // 優先放右側；線接近水平時放上方
      if (nx < -0.2 || (Math.abs(nx) <= 0.2 && ny > 0)) {
        nx = -nx;
        ny = -ny;
      }
      labelDir.set(slug, { x: nx, y: ny });
    });
    return { polylines, labelDir };
  }, [stations, layout]);

  const stationLines = useMemo(() => linesByStation(stations), [stations]);

  // ── 站名自動避讓：重要的站先擺（附近有吸菸區、轉乘站），每站依序試幾個位置，
  //    選第一個不壓到其他站名與車站圓點的；都壓到就用路線垂直方向那個。
  const labels = useMemo(() => {
    const isInter = (slug: string) => (stationLines.get(slug)?.length ?? 0) > 1;
    const dots = stations.map((s) => {
      const p = layout.pos.get(s.slug)!;
      const r = isInter(s.slug) ? 10 : 7.5;
      return { slug: s.slug, box: { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r } };
    });
    const score = (s: MrtStation) => (withPage.has(s.slug) ? 2 : 0) + (isInter(s.slug) ? 1 : 0);
    const placed: Box[] = [];
    const result = new Map<string, LabelPlace>();
    const D = Math.SQRT1_2;
    for (const s of [...stations].sort((a, b) => score(b) - score(a))) {
      const p = layout.pos.get(s.slug)!;
      const off = isInter(s.slug) ? 13 : 10;
      const dir = labelDir.get(s.slug) ?? { x: 1, y: 0 };
      const w = textWidth(mapLabel(s.name, lang));
      const at = (nx: number, ny: number): LabelPlace => ({
        x: p.x + nx * off,
        y: p.y + ny * off,
        anchor: nx > 0.35 ? 'start' : nx < -0.35 ? 'end' : 'middle',
        baseline: ny > 0.35 ? 'hanging' : ny < -0.35 ? 'auto' : 'central',
      });
      const candidates = [
        at(dir.x, dir.y),
        at(-dir.x, -dir.y),
        at(1, 0),
        at(-1, 0),
        at(0, -1),
        at(0, 1),
        at(D, -D),
        at(D, D),
        at(-D, -D),
        at(-D, D),
      ];
      const free = candidates.find((c) => {
        const b = labelBox(c, w);
        return (
          !placed.some((o) => overlaps(b, o)) &&
          !dots.some((d) => d.slug !== s.slug && overlaps(b, d.box))
        );
      });
      const chosen = free ?? candidates[0];
      placed.push(labelBox(chosen, w));
      result.set(s.slug, chosen);
    }
    return result;
  }, [stations, layout, labelDir, stationLines, withPage, lang]);

  // ── 捲動：一開始以台北車站為中心；縮放時維持畫面中心 ──
  const scrollTo = (p: Pt, z: number, smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: p.x * z - el.clientWidth / 2,
      top: p.y * z - el.clientHeight / 2,
      behavior: smooth ? 'smooth' : 'auto',
    });
  };
  useLayoutEffect(() => {
    scrollTo(layout.pos.get(layout.centerSlug)!, zoom);
    // 只在第一次排版時置中
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  const changeZoom = (next: number) => {
    const el = scrollRef.current;
    if (!el || next < 0 || next >= ZOOMS.length) return;
    const c = { x: (el.scrollLeft + el.clientWidth / 2) / zoom, y: (el.scrollTop + el.clientHeight / 2) / zoom };
    setZoomIdx(next);
    requestAnimationFrame(() => scrollTo(c, ZOOMS[next]));
  };

  // ── 搜尋：列出符合的車站，選了就跳到車站頁（或在圖上標出） ──
  const matches = useMemo(() => {
    const key = normalizeQuery(q);
    if (!key) return [];
    return stations.filter((s) => normalize(s.name).includes(key)).slice(0, 6);
  }, [stations, q]);

  const choose = (s: MrtStation) => {
    setQ('');
    if (withPage.has(s.slug)) {
      onNavigate(stationPath(s.slug, lang));
    } else {
      setSelected(s.slug);
      scrollTo(layout.pos.get(s.slug)!, zoom, true);
    }
  };

  // 沒有車站頁的站：說明最近的吸菸區有多遠
  const info = useMemo(() => {
    if (!selected) return null;
    const s = stations.find((x) => x.slug === selected);
    if (!s || withPage.has(s.slug)) return null;
    let best: { a: SmokingArea; d: number } | null = null;
    for (const a of areas) {
      const d = distanceMeters(s, a);
      if (!best || d < best.d) best = { a, d };
    }
    if (!best) return null;
    return t.stations.noneInfo(mapLabel(s.name, lang) + (lang === 'ja' ? '駅' : '站'), best.a.name, (best.d / 1000).toFixed(1));
  }, [selected, stations, withPage, areas, lang, t]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  return (
    <div className="flex h-full flex-col">
      {/* 標題與搜尋 */}
      <div className="relative z-20 border-b border-slate-200 bg-white px-4 pb-3 pt-3">
        <h2 className="text-base font-bold text-slate-900">{t.stations.mapTitle}</h2>
        <p className="text-xs text-slate-500">{t.stations.mapHint}</p>
        {/* 圖例（放在說明列，不蓋住路線圖） */}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
          <span className="flex items-center gap-1 font-semibold text-slate-800">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-slate-600 bg-white" />
            {t.stations.legendHas}
          </span>
          <span className="flex items-center gap-1 text-slate-400">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-slate-300 bg-slate-200" />
            {t.stations.legendNone}
          </span>
        </p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.stations.search}
          aria-label={t.stations.searchLabel}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        {q && (
          <ul className="absolute inset-x-4 top-full z-30 -mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {matches.length === 0 ? (
              <li className="px-4 py-3 text-sm text-slate-500">{t.stations.noMatch}</li>
            ) : (
              matches.map((s) => (
                <li key={s.slug}>
                  <button
                    type="button"
                    onClick={() => choose(s)}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50"
                  >
                    <span className="flex gap-0.5" aria-hidden>
                      {(stationLines.get(s.slug) ?? []).map((l) => (
                        <span key={l.id} className="h-3 w-1.5 rounded-sm" style={{ background: l.color }} />
                      ))}
                    </span>
                    <span className={withPage.has(s.slug) ? 'font-medium text-slate-900' : 'text-slate-400'}>
                      {mapLabel(s.name, lang)}
                    </span>
                    {withPage.has(s.slug) && (
                      <span className="ml-auto text-xs text-brand-700">
                        {t.stations.countNearby(withPage.get(s.slug)!.length)}
                      </span>
                    )}
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      {/* 路線圖（可拖曳捲動、縮放） */}
      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} className="absolute inset-0 overflow-auto bg-white" data-testid="mrt-map">
          <svg
            width={layout.width * zoom}
            height={layout.height * zoom}
            viewBox={`0 0 ${layout.width.toFixed(0)} ${layout.height.toFixed(0)}`}
            role="img"
            aria-label={t.stations.mapTitle}
            className="block select-none"
          >
            {/* 路線 */}
            {polylines.map((l) => (
              <polyline
                key={l.id}
                points={l.points}
                fill="none"
                stroke={l.color}
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* 車站 */}
            {stations.map((s) => {
              const p = layout.pos.get(s.slug)!;
              const place = labels.get(s.slug)!;
              const lines = stationLines.get(s.slug) ?? [];
              const has = withPage.has(s.slug);
              const interchange = lines.length > 1;
              const label = mapLabel(s.name, lang);
              const node = (
                <>
                  {/* 點擊範圍比圓點大，手機好點 */}
                  <circle cx={p.x} cy={p.y} r={16} fill="transparent" />
                  {selected === s.slug && (
                    <circle cx={p.x} cy={p.y} r={15} fill="none" stroke="#0f172a" strokeWidth={2} strokeDasharray="4 3" />
                  )}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={interchange ? 8 : 5.5}
                    fill={has ? '#ffffff' : '#e2e8f0'}
                    stroke={interchange ? '#1e293b' : lines[0]?.color ?? '#64748b'}
                    strokeWidth={interchange ? 3 : 3}
                  />
                  <text
                    x={place.x}
                    y={place.y}
                    textAnchor={place.anchor}
                    dominantBaseline={place.baseline}
                    fontSize={FONT}
                    fontWeight={has ? 700 : 400}
                    fill={has ? '#0f172a' : '#94a3b8'}
                    stroke="#ffffff"
                    strokeWidth={3.5}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                  >
                    {label}
                  </text>
                </>
              );
              return has ? (
                <a
                  key={s.slug}
                  href={stationPath(s.slug, lang)}
                  onClick={(e) => {
                    if (!isPlainClick(e)) return;
                    e.preventDefault();
                    onNavigate(stationPath(s.slug, lang));
                  }}
                  aria-label={`${label}：${t.stations.countNearby(withPage.get(s.slug)!.length)}`}
                  className="cursor-pointer"
                >
                  {node}
                </a>
              ) : (
                <g
                  key={s.slug}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label}：${t.stations.legendNone}`}
                  className="cursor-pointer"
                  onClick={() => setSelected(s.slug)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelected(s.slug);
                  }}
                >
                  {node}
                </g>
              );
            })}
          </svg>
        </div>

        {/* 縮放 */}
        <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => changeZoom(zoomIdx + 1)}
            disabled={zoomIdx === ZOOMS.length - 1}
            aria-label={t.stations.zoomIn}
            className="h-10 w-10 text-xl text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
          >
            ＋
          </button>
          <button
            type="button"
            onClick={() => changeZoom(zoomIdx - 1)}
            disabled={zoomIdx === 0}
            aria-label={t.stations.zoomOut}
            className="h-10 w-10 border-t border-slate-200 text-xl text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
          >
            －
          </button>
        </div>

        {/* 沒有吸菸區的車站：說明最近的在哪 */}
        {info && (
          <div
            role="status"
            className="absolute inset-x-3 bottom-3 mr-14 rounded-2xl bg-slate-900/90 p-3 text-sm leading-relaxed text-white shadow-xl"
          >
            {info}
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="ml-2 underline underline-offset-2"
            >
              {t.stations.close}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
