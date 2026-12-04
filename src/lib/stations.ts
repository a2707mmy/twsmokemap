// 捷運車站頁：車站資料型別與「車站附近的吸菸區」計算。
// 車站資料由 scripts/import-mrt.ts 從臺北捷運出入口座標開放資料產生（src/data/mrtStations.json）。
// 建置時（scripts/prerender.ts）與前端共用，兩邊算出的清單一致。

import type { Lang } from '../i18n/lang';
import { STATION_KO } from '../i18n/stationKo';
import { distanceMeters } from './geo';
import type { LatLng } from './types';

export interface MrtExit {
  /** 出口編號，例：「1」「M3」；只有一個出口的車站為 "" */
  code: string;
  lat: number;
  lng: number;
  accessible: boolean;
}

export interface MrtStation {
  /** 原始站名，例：「淡水站」「台北車站」「台北101/世貿站」 */
  name: string;
  /** 網址代碼（/station/<slug>），與吸菸區用同一個雜湊函式 */
  slug: string;
  /** 車站位置：各出口座標的平均 */
  lat: number;
  lng: number;
  exits: MrtExit[];
}

/** 車站頁列出這個距離內的吸菸區（約步行 12 分鐘） */
export const STATION_RADIUS_M = 1000;
/** 最近的吸菸區在這個距離內才產生車站頁（約步行 10 分鐘），避免沒有內容的頁面 */
export const STATION_PAGE_MAX_M = 800;
/** 每站最多列出幾處 */
export const STATION_LIST_MAX = 10;

export interface NearbyArea<A> {
  area: A;
  /** 離最近出口的距離（公尺）：使用者從那個出口出站後要走的距離 */
  distance: number;
  /** 最近的出口 */
  exit: MrtExit | null;
}

/** 車站附近的吸菸區（依「從最近出口出發」的距離排序） */
export function nearbyAreas<A extends LatLng>(station: MrtStation, areas: A[]): NearbyArea<A>[] {
  const points: (MrtExit | null)[] = station.exits.length ? station.exits : [null];
  return areas
    .map((area) => {
      let best: NearbyArea<A> = { area, distance: Infinity, exit: null };
      for (const ex of points) {
        const d = distanceMeters(ex ?? station, area);
        if (d < best.distance) best = { area, distance: d, exit: ex };
      }
      return best;
    })
    .filter((x) => x.distance <= STATION_RADIUS_M)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, STATION_LIST_MAX);
}

/** 是否值得產生車站頁：最近的吸菸區在步行約 10 分鐘內 */
export function hasStationPage(nearby: NearbyArea<unknown>[]): boolean {
  return nearby.length > 0 && nearby[0].distance <= STATION_PAGE_MAX_M;
}

/** 韓文站名（不含「역」）；沒有對照時用原名去掉「站」 */
export function stationNameKo(name: string): string {
  return STATION_KO[name] ?? name.replace(/車?站$/, '');
}

/**
 * 顯示用站名：中文照原名；日文把「站」換成「駅」（台北車站 → 台北駅）；
 * 韓文用韓文站名＋「역」（台北車站 → 타이베이역）
 */
export function stationLabel(name: string, lang: Lang): string {
  if (lang === 'zh') return name;
  if (lang === 'ko') return `${stationNameKo(name)}역`;
  return name.replace(/車站$/, '駅').replace(/站$/, '駅');
}

/** 出口名稱：「1」→ 1 號出口／1番出口／1번 출구，「M3」→ M3 出口／M3出口／M3 출구，"" → 出口／출구 */
export function exitLabel(code: string, lang: Lang): string {
  if (lang === 'ko') {
    if (!code) return '출구';
    return /^\d+$/.test(code) ? `${code}번 출구` : `${code} 출구`;
  }
  if (!code) return '出口';
  if (/^\d+$/.test(code)) return lang === 'ja' ? `${code}番出口` : `${code} 號出口`;
  return lang === 'ja' ? `${code}出口` : `${code} 出口`;
}

/** 「從 M3 出口步行約 3 分鐘」／「M3出口から徒歩約 3 分」；單一出口的車站為「從出口步行約…」 */
export function fromExitText(exit: MrtExit | null, walk: string, lang: Lang): string {
  const code = exit?.code ?? '';
  const ex = exitLabel(code, lang);
  if (lang === 'ja') return `${ex}から${walk}`;
  if (lang === 'ko') return `${ex}에서 ${walk}`;
  return code ? `從 ${ex}${walk}` : `從${ex}${walk}`;
}
