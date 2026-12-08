/**
 * 匯入「臺北市指定吸菸區」開放資料：產生 SQL 檔，由網站主人貼到 Supabase SQL Editor 執行。
 * 本程式不連資料庫、不需要任何金鑰。
 *
 * 用法：npm run import:taipei
 *
 * 產生／更新的檔案：
 * - supabase/sync-taipei.sql   ← 更新正式資料庫用：只改有變動的地點，保留每個地點的 👍 數
 *     1. 改名的地點（舊名稱附近 40 公尺內出現新名稱）→ 改名
 *     2. 已存在的地點 → 更新地址、位置、開放時間等
 *     3. 新地點 → 新增
 *     4. 官方已取消的地點 → 刪除（使用者回報的地點不受影響）
 * - supabase/seed-taipei.sql   ← 全新資料庫用的完整資料；建置時產生靜態頁、sitemap、備份資料（src/data/officialAreas.json）
 * - src/data/areaRedirects.json、vercel.json 的 redirects
 *     吸菸區網址由名稱算出（src/lib/slug.ts），改名或取消的地點舊網址會失效，
 *     改成永久轉址：改名 → 新名稱的頁面；取消 → 最近的吸菸區。已被 Google 收錄的舊網址才不會變成 404。
 *
 * 資料來源：https://data.gov.tw/dataset/177504（政府資料開放授權條款第 1 版）
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { areaSlug } from '../src/lib/slug';
import { parseSeedSql } from './seed';

const CSV_URL =
  'https://data.taipei/api/dataset/8b2fcdeb-d14b-46c4-92d8-66ad07b96a91/resource/acaa0f43-3b92-4241-b5eb-3f7fdd76b74f/download';
const SEED = 'supabase/seed-taipei.sql';
const SYNC = 'supabase/sync-taipei.sql';
const REDIRECTS = 'src/data/areaRedirects.json';
const VERCEL = 'vercel.json';
/** 舊名稱消失、且這個距離內出現新名稱 → 視為同一個地點改名 */
const RENAME_WITHIN_M = 40;

type Rec = {
  name: string;
  address: string | null;
  district: string | null;
  lat: number;
  lng: number;
  kind: 'indoor' | 'outdoor';
  note: string | null;
};

// ── 簡易 CSV 解析（處理引號內逗號與換行） ───────────────────
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c === '\r') { /* skip */ }
    else field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

function distM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371e3;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const sqlEsc = (s: string | null) => (s == null ? 'null' : `'${s.replace(/'/g, "''")}'`);

async function main() {
  console.log('↓ 下載台北市指定吸菸區資料…');
  const res = await fetch(CSV_URL);
  if (!res.ok) throw new Error(`下載失敗：HTTP ${res.status}`);
  const csv = (await res.text()).replace(/^﻿/, ''); // 去除 BOM

  const rows = parseCsv(csv);
  const header = rows[0].map((h) => h.trim());
  const idx = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`開放資料欄位改變：找不到「${name}」`);
    return i;
  };
  const iDistrict = idx('行政區');
  const iName = idx('地點');
  const iAddress = idx('地址');
  const iKind = idx('樣態');
  const iHours = idx('開放時間');
  const iLat = idx('緯度');
  const iLng = idx('經度');
  const iRel = idx('相對位置');

  const seen = new Set<string>();
  const records: Rec[] = [];
  for (const r of rows.slice(1)) {
    if (!r[iLat] || !r[iLng]) continue;
    const lat = parseFloat(r[iLat]);
    const lng = parseFloat(r[iLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const name = (r[iName] || '吸菸區').trim();
    if (seen.has(name)) continue; // 同名只留第一筆（網址由名稱算出，同名會撞網址）
    seen.add(name);
    const noteParts = [r[iHours], r[iRel]].map((x) => x?.trim()).filter(Boolean);
    records.push({
      name,
      address: (r[iAddress] || '').trim() || null,
      district: (r[iDistrict] || '').trim() || null,
      lat,
      lng,
      kind: (r[iKind] || '').includes('室內') ? 'indoor' : 'outdoor',
      note: noteParts.join('｜') || null,
    });
  }
  console.log(`✓ 解析到 ${records.length} 筆有效資料`);

  // ── 與上一版（supabase/seed-taipei.sql）比對 ──────────────────
  const prev = existsSync(SEED) ? parseSeedSql(readFileSync(SEED, 'utf8')) : [];
  const prevNames = new Set(prev.map((p) => p.name));
  const newNames = new Set(records.map((r) => r.name));
  const added = records.filter((r) => !prevNames.has(r.name));
  const gone = [...new Map(prev.filter((p) => !newNames.has(p.name)).map((p) => [p.name, p])).values()];

  const renames: { from: string; to: string }[] = [];
  const removed: typeof gone = [];
  for (const g of gone) {
    const near = added
      .map((a) => ({ a, d: distM(g, a) }))
      .sort((x, y) => x.d - y.d)[0];
    if (near && near.d <= RENAME_WITHIN_M) renames.push({ from: g.name, to: near.a.name });
    else removed.push(g);
  }
  console.log(
    `✓ 比對上一版（${prev.length} 筆）：新增 ${added.length - new Set(renames.map((x) => x.to)).size}、` +
      `改名 ${renames.length}、取消 ${removed.length}`,
  );
  for (const r of renames) console.log(`   改名：${r.from} → ${r.to}`);
  for (const r of removed) console.log(`   取消：${r.name}`);

  // ── 舊網址轉址表（累積保存：每次更新只會增加） ──────────────────
  const redirects: Record<string, string> = existsSync(REDIRECTS)
    ? JSON.parse(readFileSync(REDIRECTS, 'utf8'))
    : {};
  for (const r of renames) redirects[areaSlug(r.from)] = areaSlug(r.to);
  for (const g of removed) {
    const nearest = records.map((r) => ({ r, d: distM(g, r) })).sort((x, y) => x.d - y.d)[0].r;
    redirects[areaSlug(g.name)] = areaSlug(nearest.name);
  }
  const live = new Set(records.map((r) => areaSlug(r.name)));
  const byName = new Map(records.map((r) => [areaSlug(r.name), r]));
  for (const from of Object.keys(redirects)) {
    if (live.has(from)) { delete redirects[from]; continue; } // 名稱又回來了，不用轉
    // 目的地後來也消失了 → 一路追到現存的地點；追不到就改指最近的現存地點
    let to = redirects[from];
    const visited = new Set<string>();
    while (!live.has(to) && redirects[to] && !visited.has(to)) { visited.add(to); to = redirects[to]; }
    if (!live.has(to)) {
      const old = prev.find((p) => areaSlug(p.name) === from);
      to = old ? areaSlug(records.map((r) => ({ r, d: distM(old, r) })).sort((x, y) => x.d - y.d)[0].r.name) : '';
    }
    if (to && byName.has(to)) redirects[from] = to;
    else delete redirects[from];
  }
  const sorted = Object.fromEntries(Object.entries(redirects).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(REDIRECTS, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  console.log(`✓ 已更新舊網址轉址表：${REDIRECTS}（共 ${Object.keys(sorted).length} 筆）`);

  const vercel = JSON.parse(readFileSync(VERCEL, 'utf8'));
  vercel.redirects = Object.entries(sorted).flatMap(([from, to]) =>
    ['', '/ja', '/ko'].map((p) => ({ source: `${p}/area/${from}`, destination: `${p}/area/${to}`, permanent: true })),
  );
  // redirects 放在 rewrites 前面，方便閱讀（Vercel 本來就先處理 redirects）
  const { rewrites, ...rest } = vercel;
  writeFileSync(VERCEL, JSON.stringify({ ...rest, rewrites }, null, 2) + '\n', 'utf8');
  console.log(`✓ 已更新 ${VERCEL} 的 redirects`);

  // ── 完整種子檔（全新資料庫用；建置時也從這裡產生靜態頁與備份資料） ──
  const values = records
    .map(
      (r) =>
        `  (${sqlEsc(r.name)}, ${sqlEsc(r.address)}, ${sqlEsc(r.district)}, ` +
        `st_setsrid(st_makepoint(${r.lng}, ${r.lat}), 4326)::geography, ` +
        `'${r.kind}', 'official', 'approved', ${sqlEsc(r.note)})`,
    )
    .join(',\n');
  writeFileSync(
    SEED,
    `-- 台北市指定吸菸區種子資料（由 scripts/import-taipei.ts 產生，共 ${records.length} 筆）\n` +
      `-- 用法：全新資料庫才用這個檔；正式資料庫請改用 supabase/sync-taipei.sql（會保留 👍 數）。\n` +
      `delete from public.smoking_areas where source = 'official';\n` +
      `insert into public.smoking_areas (name, address, district, location, kind, source, status, note) values\n` +
      `${values};\n`,
    'utf8',
  );
  console.log(`✓ 已產生完整種子檔：${SEED}`);

  // ── 正式資料庫更新檔（保留 👍 數） ──────────────────────────
  const tmpValues = records
    .map(
      (r) =>
        `  (${sqlEsc(r.name)}, ${sqlEsc(r.address)}, ${sqlEsc(r.district)}, ${r.lng}, ${r.lat}, '${r.kind}', ${sqlEsc(r.note)})`,
    )
    .join(',\n');
  const renameSql = renames
    .map((r) => `update public.smoking_areas set name = ${sqlEsc(r.to)} where source = 'official' and name = ${sqlEsc(r.from)};`)
    .join('\n');
  const sync = `-- 台北市指定吸菸區：更新到最新官方資料（由 scripts/import-taipei.ts 產生，共 ${records.length} 筆）
-- 用法：整段貼到 Supabase SQL Editor 按 Run。
-- 只改有變動的地點，保留每個地點的 👍 數；使用者回報的地點（source = 'user'）不受影響。
-- 全部在同一個交易裡：任何一步出錯，整段都不會生效。

begin;

create temp table _official (
  name text primary key, address text, district text,
  lng double precision, lat double precision, kind text, note text
) on commit drop;

insert into _official (name, address, district, lng, lat, kind, note) values
${tmpValues};

-- 1. 改名（${renames.length} 筆）
${renameSql || '-- （無）'}

-- 2. 同名重複只留一筆（留 👍 最多的）
delete from public.smoking_areas a
 using public.smoking_areas b
 where a.source = 'official' and b.source = 'official' and a.name = b.name
   and (a.upvotes < b.upvotes or (a.upvotes = b.upvotes and a.id > b.id));

-- 3. 更新已存在的地點
update public.smoking_areas a
   set address = o.address, district = o.district,
       location = st_setsrid(st_makepoint(o.lng, o.lat), 4326)::geography,
       kind = o.kind, note = o.note, status = 'approved'
  from _official o
 where a.source = 'official' and a.name = o.name;

-- 4. 新增
insert into public.smoking_areas (name, address, district, location, kind, source, status, note)
select o.name, o.address, o.district, st_setsrid(st_makepoint(o.lng, o.lat), 4326)::geography,
       o.kind, 'official', 'approved', o.note
  from _official o
 where not exists (select 1 from public.smoking_areas a where a.source = 'official' and a.name = o.name);

-- 5. 刪除官方已取消的地點（${removed.length} 筆）
delete from public.smoking_areas a
 where a.source = 'official' and not exists (select 1 from _official o where o.name = a.name);

commit;

-- 檢查：應該顯示 ${records.length}
select count(*) as official_count from public.smoking_areas where source = 'official';
`;
  writeFileSync(SYNC, sync, 'utf8');
  console.log(`✓ 已產生正式資料庫更新檔：${SYNC}（請貼到 Supabase SQL Editor 按 Run）`);
}

main().catch((e) => {
  console.error('✗ 匯入失敗：', e.message ?? e);
  process.exit(1);
});
