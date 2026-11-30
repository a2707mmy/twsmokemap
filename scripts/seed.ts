// 解析 supabase/seed-taipei.sql（由 scripts/import-taipei.ts 產生）成吸菸區清單，
// 供建置時產生每個吸菸區的靜態頁與 sitemap 使用。

export interface SeedArea {
  name: string;
  address: string | null;
  district: string | null;
  lat: number;
  lng: number;
  kind: 'indoor' | 'outdoor';
  source: 'official' | 'user';
  note: string | null;
}

const STR = `'((?:[^']|'')*)'`; // SQL 字串（'' 為跳脫的單引號）
const STR_OR_NULL = `(?:${STR}|null)`;
const ROW = new RegExp(
  `\\(${STR_OR_NULL}, ${STR_OR_NULL}, ${STR_OR_NULL}, ` +
    `st_setsrid\\(st_makepoint\\((-?[\\d.]+), (-?[\\d.]+)\\), 4326\\)::geography, ` +
    `'(indoor|outdoor)', '(official|user)', '(?:approved|pending)', ${STR_OR_NULL}\\)`,
  'g',
);

const unq = (s: string | undefined) => (s === undefined ? null : s.replace(/''/g, "'"));

export function parseSeedSql(sql: string): SeedArea[] {
  const areas: SeedArea[] = [];
  for (const m of sql.matchAll(ROW)) {
    areas.push({
      name: unq(m[1]) ?? '',
      address: unq(m[2]),
      district: unq(m[3]),
      lng: Number(m[4]),
      lat: Number(m[5]),
      kind: m[6] as SeedArea['kind'],
      source: m[7] as SeedArea['source'],
      note: unq(m[8]),
    });
  }
  // 防呆：資料列數與解析結果不符代表格式變了，寧可建置失敗也不要默默少頁
  const rowCount = sql.split('\n').filter((l) => /^\s*\(/.test(l)).length;
  if (areas.length !== rowCount) {
    throw new Error(`seed 解析數量不符：資料列 ${rowCount}，解析出 ${areas.length}`);
  }
  return areas;
}
