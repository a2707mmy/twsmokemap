// 產生 src/data/officialAreas.json：台北市官方吸菸區的備份（由 supabase/seed-taipei.sql 轉成）。
//
// 用途：前端向資料庫（Supabase）要資料失敗或逾時時，改用這份備份（src/lib/data.ts）。
// - 搜尋引擎（Googlebot）執行網頁時若拿不到資料庫資料，吸菸區頁仍顯示正確內容，
//   不會因為「找不到」而被改回首頁網址（曾造成 Search Console「頁面會重新導向」）。
// - 資料庫暫停或故障時，網站仍能顯示官方吸菸區。
// 建置時（npm run build）自動執行，與靜態頁、sitemap 使用同一份資料。

import { readFileSync, writeFileSync } from 'node:fs';
import { areaSlug } from '../src/lib/slug';
import type { SmokingArea } from '../src/lib/types';
import { parseSeedSql } from './seed';

const SEED = 'supabase/seed-taipei.sql';
const OUT = 'src/data/officialAreas.json';

const seen = new Set<string>();
const areas: SmokingArea[] = [];
for (const a of parseSeedSql(readFileSync(SEED, 'utf8'))) {
  const slug = areaSlug(a.name);
  if (seen.has(slug)) continue; // 開放資料中完全重複的列
  seen.add(slug);
  areas.push({
    id: `seed:${slug}`,
    name: a.name,
    address: a.address,
    district: a.district,
    lat: a.lat,
    lng: a.lng,
    kind: a.kind,
    source: a.source,
    status: 'approved',
    note: a.note,
    upvotes: 0,
    created_at: '',
  });
}

const json = JSON.stringify(areas) + '\n';
let prev = '';
try {
  prev = readFileSync(OUT, 'utf8');
} catch {
  /* 第一次產生 */
}
if (prev !== json) writeFileSync(OUT, json, 'utf8');
console.log(`✓ 官方吸菸區備份：${areas.length} 筆 → ${OUT}${prev === json ? '（無變更）' : ''}`);
