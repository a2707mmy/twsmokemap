import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Dict } from '../../i18n/dict';
import type { Lang } from '../../i18n/lang';
import { distanceMeters } from '../../lib/geo';
import { linesByStation, MRT_LINES, resolveStation } from '../../lib/mrtLines';
import { routeOctilinear, SCHEMATIC_POS, stationCodes } from '../../lib/mrtSchematic';
import { stationPath } from '../../lib/routes';
import { stationLabel, stationNameKo, type MrtStation, type NearbyArea } from '../../lib/stations';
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

// ── 版面常數（px） ─────────────────────────────────────────
/** 格線 1 格的像素（站與站多半相距 1.5 格） */
const UNIT = 46;
const PAD = 110;
const LINE_W = 8;
const CORNER_R = 16;
const BADGE_W = 34;
const BADGE_H = 18;
const BADGE_GAP = 2;
const FRAME_PAD = 3;
/** 縮放範圍（連續縮放：兩指捏合、觸控板捏合、Ctrl+滾輪、＋／－按鈕） */
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2;
/** ＋／－按鈕每按一次的倍率 */
const ZOOM_STEP = 1.25;
/** 捏合靈敏度：手指距離變為 k 倍時，縮放變為 k^0.8 倍（比 1:1 稍慢，較好控制） */
const PINCH_SENSITIVITY = 0.8;
/** 觸控板捏合／Ctrl＋滾輪的靈敏度 */
const WHEEL_SENSITIVITY = 0.008;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
/** 預設縮放：手機 0.75（多看幾站）、桌機 0.9 */
const defaultZoom = () => (typeof window !== 'undefined' && window.innerWidth < 640 ? 0.75 : 0.9);
/** 附近吸菸區處數的綠色圓點（站號方塊右上角） */
const BUBBLE_R = 9;
const BRAND = '#0b7575';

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
interface Pt {
  x: number;
  y: number;
}

/** 路線圖上的站名：去掉「站」（台北車站保留全名；日文為「台北駅」、韓文為「타이베이역」） */
function mapLabel(name: string, lang: Lang): string {
  if (lang === 'ko') return name === '台北車站' ? stationLabel(name, lang) : stationNameKo(name);
  if (name === '台北車站') return lang === 'ja' ? '台北駅' : '台北車站';
  return name.replace(/站$/, '');
}

/** 搜尋用：去空白、臺→台 */
const normalize = (s: string) => s.replace(/\s+/g, '').replace(/臺/g, '台').toLowerCase();
/** 使用者輸入另外去掉結尾的「站／車站／駅／역」 */
const normalizeQuery = (s: string) => normalize(s).replace(/(車站|站|駅|역)$/, '');

const isPlainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

/** 估算文字寬度：中日文字約一個字高，英數約 0.6 */
const textWidth = (s: string, font: number) =>
  [...s].reduce((w, ch) => w + (/[\u0000-ÿ]/.test(ch) ? font * 0.62 : font), 0) + 4;

function labelBox(p: LabelPlace, w: number, font: number): Box {
  const x0 = p.anchor === 'start' ? p.x : p.anchor === 'end' ? p.x - w : p.x - w / 2;
  const h = font + 3;
  const y0 = p.baseline === 'central' ? p.y - h / 2 : p.baseline === 'hanging' ? p.y : p.y - h * 0.85;
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inside = (p: Pt, b: Box) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;

/** 折線轉成轉角為圓弧的 SVG path（像官方路網圖的線條） */
function roundedPath(pts: Pt[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const a = pts[i - 1];
    const b = pts[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y);
    const lb = Math.hypot(b.x - p.x, b.y - p.y);
    const ux = (p.x - a.x) / la;
    const uy = (p.y - a.y) / la;
    const vx = (b.x - p.x) / lb;
    const vy = (b.y - p.y) / lb;
    if (Math.abs(ux * vy - uy * vx) < 1e-6) {
      d += ` L${p.x.toFixed(1)},${p.y.toFixed(1)}`; // 直線上的點，不需轉角
      continue;
    }
    const r = Math.min(CORNER_R, la / 2, lb / 2);
    d += ` L${(p.x - ux * r).toFixed(1)},${(p.y - uy * r).toFixed(1)}`;
    d += ` Q${p.x.toFixed(1)},${p.y.toFixed(1)} ${(p.x + vx * r).toFixed(1)},${(p.y + vy * r).toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last.x.toFixed(1)},${last.y.toFixed(1)}`;
}

export default function MrtMap({ stations, withPage, areas, lang, t, onNavigate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(defaultZoom);
  /** 手勢處理用（事件監聽器只註冊一次，要讀最新值） */
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const codes = useMemo(() => stationCodes(stations), [stations]);
  const stationLines = useMemo(() => linesByStation(stations), [stations]);

  // ── 版面：格線座標 → 像素；路線（含轉角圓弧） ──
  const layout = useMemo(() => {
    const keyOf = new Map<string, string>(); // slug → SCHEMATIC_POS 的站名
    for (const key of Object.keys(SCHEMATIC_POS)) {
      const st = resolveStation(key, stations);
      if (st) keyOf.set(st.slug, key);
    }
    const xs = Object.values(SCHEMATIC_POS).map((p) => p[0]);
    const ys = Object.values(SCHEMATIC_POS).map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const toPx = ([x, y]: [number, number]): Pt => ({ x: (x - minX) * UNIT + PAD, y: (y - minY) * UNIT + PAD });

    const pos = new Map<string, Pt>();
    keyOf.forEach((key, slug) => pos.set(slug, toPx(SCHEMATIC_POS[key])));

    const paths: { id: string; color: string; d: string; pts: Pt[] }[] = [];
    for (const line of MRT_LINES) {
      line.segments.forEach((seg, i) => {
        const grid = seg.map((k) => SCHEMATIC_POS[k]).filter(Boolean);
        const full: [number, number][] = [grid[0]];
        for (let j = 1; j < grid.length; j++) full.push(...routeOctilinear(grid[j - 1], grid[j]));
        const pts = full.map(toPx);
        paths.push({ id: `${line.id}-${i}`, color: line.color, d: roundedPath(pts), pts });
      });
    }

    const centerSlug = resolveStation('台北車站', stations)?.slug ?? stations[0].slug;
    return {
      pos,
      paths,
      width: (Math.max(...xs) - minX) * UNIT + PAD * 2,
      height: (Math.max(...ys) - minY) * UNIT + PAD * 2,
      centerSlug,
    };
  }, [stations]);

  // ── 站號方塊的大小（轉乘站並排多個） ──
  const badgeBox = (slug: string): Box => {
    const p = layout.pos.get(slug)!;
    const n = codes.get(slug)?.length ?? 1;
    const w = n * BADGE_W + (n - 1) * BADGE_GAP + (n > 1 ? FRAME_PAD * 2 : 0);
    const h = BADGE_H + (n > 1 ? FRAME_PAD * 2 : 0);
    return { x0: p.x - w / 2, y0: p.y - h / 2, x1: p.x + w / 2, y1: p.y + h / 2 };
  };

  // ── 站名擺放：每站試 8 個方向，用分數選位置——
  //    壓到其他站名最嚴重、其次壓到站號方塊、再來是壓到路線；重要的站先擺。
  const labels = useMemo(() => {
    const linePts: Pt[] = [];
    for (const { pts } of layout.paths) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5));
        for (let k = 0; k <= n; k++) linePts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
      }
    }
    // 障礙物：站號方塊（有吸菸區的站連同右上角的處數圓點）
    const badges = new Map<string, Box>();
    layout.pos.forEach((_, slug) => {
      const b = badgeBox(slug);
      badges.set(slug, withPage.has(slug) ? { ...b, x1: b.x1 + BUBBLE_R, y0: b.y0 - BUBBLE_R } : b);
    });

    const isInter = (slug: string) => (codes.get(slug)?.length ?? 0) > 1;
    const score = (s: MrtStation) => (withPage.has(s.slug) ? 2 : 0) + (isInter(s.slug) ? 1 : 0);
    const placed: Box[] = [];
    const result = new Map<string, LabelPlace>();
    for (const s of [...stations].sort((a, b) => score(b) - score(a))) {
      const p = layout.pos.get(s.slug);
      if (!p) continue;
      const bb = badges.get(s.slug)!;
      const font = withPage.has(s.slug) ? 14 : 13;
      const w = textWidth(mapLabel(s.name, lang), font);
      const gx = (bb.x1 - bb.x0) / 2 + 5;
      const gy = (bb.y1 - bb.y0) / 2 + 3;
      const candidates: LabelPlace[] = [
        { x: p.x + gx, y: p.y, anchor: 'start', baseline: 'central' },
        { x: p.x - gx, y: p.y, anchor: 'end', baseline: 'central' },
        { x: p.x, y: p.y - gy, anchor: 'middle', baseline: 'auto' },
        { x: p.x, y: p.y + gy, anchor: 'middle', baseline: 'hanging' },
        { x: p.x + gx - 6, y: p.y - gy, anchor: 'start', baseline: 'auto' },
        { x: p.x + gx - 6, y: p.y + gy, anchor: 'start', baseline: 'hanging' },
        { x: p.x - gx + 6, y: p.y - gy, anchor: 'end', baseline: 'auto' },
        { x: p.x - gx + 6, y: p.y + gy, anchor: 'end', baseline: 'hanging' },
      ];
      let best = candidates[0];
      let bestScore = Infinity;
      for (const [ci, c] of candidates.entries()) {
        const box = labelBox(c, w, font);
        let sc = ci >= 4 ? 4 : 0; // 斜角稍微不優先：站名盡量貼在自己的站旁
        for (const o of placed) if (overlaps(box, o)) sc += 1000;
        badges.forEach((b, slug) => {
          if (slug !== s.slug && overlaps(box, b)) sc += 300;
        });
        for (const lp of linePts) if (inside(lp, box)) sc += 2;
        // 站名離別站比離自己還近，會被看成別站的名字
        const cx = (box.x0 + box.x1) / 2;
        const cy = (box.y0 + box.y1) / 2;
        const own = Math.hypot(cx - p.x, cy - p.y);
        layout.pos.forEach((op, slug) => {
          if (slug !== s.slug && Math.hypot(cx - op.x, cy - op.y) < own) sc += 400;
        });
        if (sc < bestScore) {
          bestScore = sc;
          best = c;
          if (sc === 0) break;
        }
      }
      placed.push(labelBox(best, w, font));
      result.set(s.slug, best);
    }
    return result;
    // badgeBox 只依賴 layout 與 codes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations, layout, codes, withPage, lang]);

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

  /**
   * 縮放到 z，並讓內容座標 anchor（未縮放的 SVG 座標）停在捲動區裡的 screen 位置。
   * flushSync：先讓 SVG 換成新尺寸，再設定捲動位置，畫面才不會跳動。
   */
  const applyZoom = (z: number, anchor: Pt, screen: Pt) => {
    const el = scrollRef.current;
    if (!el) return;
    const nz = clampZoom(z);
    flushSync(() => setZoom(nz));
    zoomRef.current = nz;
    el.scrollLeft = anchor.x * nz - screen.x;
    el.scrollTop = anchor.y * nz - screen.y;
  };
  const applyZoomRef = useRef(applyZoom);
  applyZoomRef.current = applyZoom;

  /** ＋／－按鈕：以畫面中心縮放 */
  const zoomBy = (factor: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const screen = { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    const z = zoomRef.current;
    applyZoom(z * factor, { x: (el.scrollLeft + screen.x) / z, y: (el.scrollTop + screen.y) / z }, screen);
  };

  // ── 手勢縮放：兩指捏合（手機）、觸控板捏合／Ctrl+滾輪（電腦） ──
  // 捲動區設了 touch-action: pan-x pan-y，瀏覽器不會把捏合當成整頁縮放，改由這裡處理；
  // 縮放以兩指中點為中心，手指移動時圖也跟著走。單指拖曳仍是原生捲動。
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const local = (x: number, y: number): Pt => {
      const r = el.getBoundingClientRect();
      return { x: x - r.left, y: y - r.top };
    };
    const contentAt = (screen: Pt): Pt => {
      const z = zoomRef.current;
      return { x: (el.scrollLeft + screen.x) / z, y: (el.scrollTop + screen.y) / z };
    };
    const two = (t: TouchList) => {
      const a = t[0];
      const b = t[1];
      return {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        mid: local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
      };
    };

    let pinch: { dist: number; zoom: number; anchor: Pt } | null = null;
    // 每個畫面更新只套用一次（touchmove 觸發頻率可能比螢幕更新還高）
    let frame = 0;
    let pending: (() => void) | null = null;
    const schedule = (fn: () => void) => {
      pending = fn;
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          const run = pending;
          pending = null;
          run?.();
        });
      }
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const { dist, mid } = two(e.touches);
      pinch = { dist: Math.max(dist, 1), zoom: zoomRef.current, anchor: contentAt(mid) };
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const { dist, mid } = two(e.touches);
      const p = pinch;
      schedule(() => applyZoomRef.current(p.zoom * (dist / p.dist) ** PINCH_SENSITIVITY, p.anchor, mid));
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    // iOS Safari 的整頁縮放手勢事件
    const onGesture = (e: Event) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return; // 觸控板捏合會以 Ctrl+滾輪 送出；一般滾輪照常捲動
      e.preventDefault();
      const screen = local(e.clientX, e.clientY);
      const anchor = contentAt(screen);
      applyZoomRef.current(zoomRef.current * Math.exp(-e.deltaY * WHEEL_SENSITIVITY), anchor, screen);
    };

    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    el.addEventListener('gesturestart', onGesture);
    el.addEventListener('gesturechange', onGesture);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('gesturestart', onGesture);
      el.removeEventListener('gesturechange', onGesture);
      el.removeEventListener('wheel', onWheel);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // ── 搜尋：列出符合的車站，選了就跳到車站頁（或在圖上標出） ──
  const matches = useMemo(() => {
    const key = normalizeQuery(q);
    if (!key) return [];
    // 中文站名一律可搜尋；韓文版另外比對韓文站名
    return stations
      .filter(
        (s) => normalize(s.name).includes(key) || (lang === 'ko' && normalize(stationNameKo(s.name)).includes(key)),
      )
      .slice(0, 6);
  }, [stations, q, lang]);

  const choose = (s: MrtStation) => {
    setQ('');
    if (withPage.has(s.slug)) {
      onNavigate(stationPath(s.slug, lang));
    } else {
      setSelected(s.slug);
      const p = layout.pos.get(s.slug);
      if (p) scrollTo(p, zoom, true);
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
    return t.stations.noneInfo(
      lang === 'zh' ? mapLabel(s.name, lang) + '站' : stationLabel(s.name, lang),
      best.a.name,
      (best.d / 1000).toFixed(1),
    );
  }, [selected, stations, withPage, areas, lang, t]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  // SVG 內容與縮放無關，記住結果：縮放時只更新外層 <svg> 的尺寸，手勢才會順
  const svgContent = useMemo(
    () => (
      <>
                {/* 路線 */}
                {layout.paths.map((l) => (
                  <path
                    key={l.id}
                    d={l.d}
                    fill="none"
                    stroke={l.color}
                    strokeWidth={LINE_W}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
    
                {/* 車站：站號方塊＋站名 */}
                {stations.map((s) => {
                  const p = layout.pos.get(s.slug);
                  if (!p) return null;
                  const place = labels.get(s.slug)!;
                  const list = codes.get(s.slug) ?? [];
                  const has = withPage.has(s.slug);
                  const label = mapLabel(s.name, lang);
                  const box = badgeBox(s.slug);
                  const inter = list.length > 1;
                  const node = (
                    <>
                      {/* 點擊範圍比方塊大，手機好點 */}
                      <rect
                        x={box.x0 - 8}
                        y={box.y0 - 8}
                        width={box.x1 - box.x0 + 16}
                        height={box.y1 - box.y0 + 16}
                        fill="transparent"
                      />
                      {selected === s.slug && (
                        <rect
                          x={box.x0 - 6}
                          y={box.y0 - 6}
                          width={box.x1 - box.x0 + 12}
                          height={box.y1 - box.y0 + 12}
                          rx={8}
                          fill="none"
                          stroke="#0f172a"
                          strokeWidth={2}
                          strokeDasharray="4 3"
                        />
                      )}
                      <g opacity={has ? 1 : 0.75}>
                        {inter && (
                          <rect
                            x={box.x0}
                            y={box.y0}
                            width={box.x1 - box.x0}
                            height={box.y1 - box.y0}
                            rx={6}
                            fill="#1e293b"
                          />
                        )}
                        {list.map(({ line, code }, i) => {
                          const bx = box.x0 + (inter ? FRAME_PAD : 0) + i * (BADGE_W + BADGE_GAP);
                          const by = box.y0 + (inter ? FRAME_PAD : 0);
                          return (
                            <g key={line.id}>
                              <rect
                                x={bx}
                                y={by}
                                width={BADGE_W}
                                height={BADGE_H}
                                rx={4}
                                fill="#ffffff"
                                stroke={line.color}
                                strokeWidth={2.5}
                              />
                              <text
                                x={bx + BADGE_W / 2}
                                y={by + BADGE_H / 2 + 0.5}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize={10}
                                fontWeight={800}
                                fill={line.color === '#f5d000' ? '#8a6d00' : line.color}
                              >
                                {code}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                      {/* 附近吸菸區處數 */}
                      {has && (
                        <g>
                          <circle
                            cx={box.x1 + 1}
                            cy={box.y0 - 1}
                            r={BUBBLE_R}
                            fill={BRAND}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                          <text
                            x={box.x1 + 1}
                            y={box.y0 - 0.5}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={10}
                            fontWeight={800}
                            fill="#ffffff"
                          >
                            {withPage.get(s.slug)!.length}
                          </text>
                        </g>
                      )}
                      <text
                        x={place.x}
                        y={place.y}
                        textAnchor={place.anchor}
                        dominantBaseline={place.baseline}
                        fontSize={has ? 14 : 13}
                        fontWeight={has ? 800 : 500}
                        fill={has ? '#0f172a' : '#94a3b8'}
                        stroke="#ffffff"
                        strokeWidth={4}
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
      </>
    ),
    // badgeBox 只依賴 layout 與 codes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, labels, codes, withPage, selected, lang, t, onNavigate],
  );

  return (
    <div className="flex h-full flex-col">
      {/* 標題與搜尋 */}
      <div className="relative z-20 border-b border-slate-200 bg-white px-4 pb-3 pt-3">
        <h2 className="text-base font-bold text-slate-900">{t.stations.mapTitle}</h2>
        <p className="text-xs text-slate-500">{t.stations.mapHint}</p>
        {/* 圖例（放在說明列，不蓋住路線圖） */}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
          <span className="flex items-center gap-1 font-semibold text-slate-800">
            <span
              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
              style={{ background: BRAND }}
            >
              3
            </span>
            {t.stations.legendHas}
          </span>
          <span className="flex items-center gap-1 text-slate-400">
            <span className="inline-block h-2.5 w-4 rounded-sm border-2 border-slate-300 bg-white" />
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
        <div
          ref={scrollRef}
          className="absolute inset-0 overflow-auto overscroll-contain bg-white"
          style={{ touchAction: 'pan-x pan-y' }}
          data-testid="mrt-map"
        >
          <svg
            width={layout.width * zoom}
            height={layout.height * zoom}
            viewBox={`0 0 ${layout.width.toFixed(0)} ${layout.height.toFixed(0)}`}
            role="img"
            aria-label={t.stations.mapTitle}
            className="block select-none"
          >
            {svgContent}
          </svg>
        </div>

        {/* 縮放 */}
        <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => zoomBy(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM - 1e-6}
            aria-label={t.stations.zoomIn}
            className="h-10 w-10 text-xl text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
          >
            ＋
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1 / ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM + 1e-6}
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
            <button type="button" onClick={() => setSelected(null)} className="ml-2 underline underline-offset-2">
              {t.stations.close}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
