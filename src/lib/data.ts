import { HAS_SUPABASE } from './config';
import { distanceMeters } from './geo';
import { SAMPLE_AREAS, SAMPLE_SMELL_REPORTS } from './sampleData';
import { supabase } from './supabase';
import type {
  LatLng,
  ReportType,
  SmellReport,
  SmokingArea,
  SmokingAreaKind,
  TimeSlot,
} from './types';

// ── Demo 模式的記憶體資料（session 期間有效） ──────────────
const demoAreas: SmokingArea[] = [...SAMPLE_AREAS];
const demoReports: SmellReport[] = [...SAMPLE_SMELL_REPORTS];

// ── 吸菸區 ──────────────────────────────────────────────

/** 取得中心點附近、半徑內的吸菸區，依距離排序。 */
export async function fetchNearbyAreas(
  center: LatLng,
  radiusM: number,
): Promise<SmokingArea[]> {
  if (HAS_SUPABASE && supabase) {
    try {
      const { data, error } = await withTimeout(
        supabase.rpc('nearby_smoking_areas', { lat: center.lat, lng: center.lng, radius_m: radiusM }),
        DB_TIMEOUT_MS,
      );
      if (error) throw error;
      return (data ?? []) as SmokingArea[];
    } catch {
      // 拿不到資料庫資料（故障、暫停、逾時，或搜尋引擎執行網頁時的連線限制）：
      // 改用打包的官方吸菸區備份，頁面內容才不會變成「找不到」
      const { default: snapshot } = await import('../data/officialAreas.json');
      return nearbyFrom(snapshot as SmokingArea[], center, radiusM);
    }
  }

  // demo fallback
  return nearbyFrom(demoAreas, center, radiusM);
}

/** 資料庫多久沒回應就改用備份 */
const DB_TIMEOUT_MS = 4000;

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** 本地計算距離 + 過濾 + 排序 */
function nearbyFrom(list: SmokingArea[], center: LatLng, radiusM: number): SmokingArea[] {
  return list
    .map((a) => ({ ...a, distance_m: distanceMeters(center, { lat: a.lat, lng: a.lng }) }))
    .filter((a) => (a.distance_m ?? Infinity) <= radiusM)
    .sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0));
}

/**
 * 取得所有（已核准）吸菸區，並附上與 center 的距離（供清單排序）。
 * 重用 nearby RPC 搭配極大半徑，免額外 SQL；前端再依地圖視野過濾顯示。
 */
export async function fetchAllAreas(center: LatLng): Promise<SmokingArea[]> {
  return fetchNearbyAreas(center, 100000); // 100km，足以涵蓋全台北
}

export interface NewSmokingArea {
  name: string;
  address?: string;
  district?: string;
  lat: number;
  lng: number;
  kind: SmokingAreaKind;
  note?: string;
}

/** 新增使用者眾包吸菸區（寫入 pending，待審核）。 */
export async function addSmokingArea(input: NewSmokingArea): Promise<void> {
  if (HAS_SUPABASE && supabase) {
    const { error } = await supabase.from('smoking_areas').insert({
      name: input.name,
      address: input.address ?? null,
      district: input.district ?? null,
      // PostGIS：以 WKT 寫入點位
      location: `SRID=4326;POINT(${input.lng} ${input.lat})`,
      kind: input.kind,
      source: 'user',
      status: 'pending',
      note: input.note ?? null,
    });
    if (error) throw error;
    return;
  }

  // demo fallback
  demoAreas.push({
    id: `demo-${Date.now()}`,
    name: input.name,
    address: input.address ?? null,
    district: input.district ?? null,
    lat: input.lat,
    lng: input.lng,
    kind: input.kind,
    source: 'user',
    status: 'pending',
    note: input.note ?? null,
    upvotes: 0,
    created_at: new Date().toISOString(),
  });
}

/**
 * 「👍 這裡正確」：對吸菸區 +1，回傳新的票數。
 * 資料庫函式 upvote_smoking_area 只會對已核准的吸菸區 +1（找不到則回傳 null）。
 */
export async function upvoteArea(id: string): Promise<number | null> {
  // 備份資料（資料庫連不上時顯示的官方吸菸區）沒有資料庫 id，無法投票
  if (id.startsWith('seed:')) throw new Error('資料庫暫時無法連線');
  if (HAS_SUPABASE && supabase) {
    const { data, error } = await supabase.rpc('upvote_smoking_area', { area_id: id });
    if (error) throw error;
    return typeof data === 'number' ? data : null;
  }
  // demo fallback
  const a = demoAreas.find((x) => x.id === id && x.status === 'approved');
  if (!a) return null;
  a.upvotes += 1;
  return a.upvotes;
}

// ── 這台裝置投過票的吸菸區（避免同一人重複按；只是第一層防護，可被清除） ──
const VOTED_KEY = 'twsmokemap_upvoted';

/** 以吸菸區名稱記錄（資料重新匯入後 uuid 會變，名稱不會） */
export function hasVoted(name: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(VOTED_KEY) ?? '[]') as string[]).includes(name);
  } catch {
    return false;
  }
}

export function rememberVote(name: string): void {
  try {
    const list = JSON.parse(localStorage.getItem(VOTED_KEY) ?? '[]') as string[];
    if (!list.includes(name)) localStorage.setItem(VOTED_KEY, JSON.stringify([...list, name]));
  } catch {
    /* 無法存取 localStorage（例如無痕模式）：不影響投票本身 */
  }
}

// ── 煙味回報 ────────────────────────────────────────────

/** 取得所有煙味回報（用於熱區圖）。透過 RPC 取出 lat/lng（location 為 PostGIS 欄位）。 */
export async function fetchSmellReports(): Promise<SmellReport[]> {
  if (HAS_SUPABASE && supabase) {
    const { data, error } = await supabase.rpc('all_smell_reports');
    if (error) throw error;
    return (data ?? []) as SmellReport[];
  }
  return [...demoReports];
}

export interface NewSmellReport {
  lat: number;
  lng: number;
  report_type: ReportType;
  time_slot: TimeSlot;
  note?: string;
}

/** 新增煙味回報。 */
export async function addSmellReport(input: NewSmellReport): Promise<void> {
  if (HAS_SUPABASE && supabase) {
    const { error } = await supabase.from('smell_reports').insert({
      location: `SRID=4326;POINT(${input.lng} ${input.lat})`,
      report_type: input.report_type,
      time_slot: input.time_slot,
      note: input.note ?? null,
    });
    if (error) throw error;
    return;
  }

  demoReports.push({
    id: `sr-${Date.now()}`,
    lat: input.lat,
    lng: input.lng,
    report_type: input.report_type,
    time_slot: input.time_slot,
    note: input.note ?? null,
    created_at: new Date().toISOString(),
  });
}

// ── 聯繫開發者（意見回饋） ──────────────────────────────────
export interface NewFeedback {
  message: string;
  contact?: string;
}

/** 送出使用者意見／建議。開發者於 Supabase 後台檢視。 */
export async function addFeedback(input: NewFeedback): Promise<void> {
  if (HAS_SUPABASE && supabase) {
    const { error } = await supabase.from('feedback').insert({
      message: input.message,
      contact: input.contact ?? null,
    });
    if (error) throw error;
    return;
  }
  // demo 模式：無後端，僅在 console 記錄
  console.info('[demo] feedback:', input);
}
