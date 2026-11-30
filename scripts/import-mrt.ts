// 匯入臺北捷運車站出入口座標，產生 src/data/mrtStations.json（車站頁使用）。
//
// 資料來源：政府資料開放平臺「臺北捷運車站出入口座標」（臺北大眾捷運股份有限公司）
//   https://data.gov.tw/dataset/128428 ，政府資料開放授權條款第 1 版
// 檔案為 Big5 編碼 CSV，欄位：項次, 出入口名稱, 出入口編號, 經度, 緯度, 是否為無障礙用
// 出入口名稱格式為「淡水站出口1」「中山國中站出口」，台北車站為「台北車站M1」。
//
// 用法：
//   npx tsx scripts/import-mrt.ts               從 data.taipei 下載最新 CSV
//   npx tsx scripts/import-mrt.ts <本機CSV路徑>   使用已下載的檔案

import { readFileSync, writeFileSync } from 'node:fs';
import { areaSlug } from '../src/lib/slug';
import type { MrtExit, MrtStation } from '../src/lib/stations';

const SOURCE_URL =
  'https://data.taipei/api/dataset/cfa4778c-62c1-497b-b704-756231de348b/resource/307a7f61-e302-4108-a817-877ccbfca7c1/download';
const OUT = 'src/data/mrtStations.json';

async function loadCsv(): Promise<string> {
  const local = process.argv[2];
  const bytes = local
    ? readFileSync(local)
    : Buffer.from(await (await fetch(SOURCE_URL)).arrayBuffer());
  return new TextDecoder('big5').decode(bytes);
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

async function main() {
  const lines = (await loadCsv()).split(/\r?\n/).filter((l) => l.trim());
  const header = lines.shift() ?? '';
  if (!header.includes('出入口名稱') || !header.includes('經度')) {
    throw new Error(`CSV 欄位不符預期：${header}`);
  }

  const byStation = new Map<string, MrtExit[]>();
  let skipped = 0;
  for (const line of lines) {
    const [, rawName, rawCode, lngStr, latStr, accessible] = line.split(',').map((s) => s.trim());
    // 「淡水站出口1」→ 淡水站 / 1；「中山國中站出口」→ 中山國中站 / ""；「台北車站M3」→ 台北車站 / M3
    const m = rawName?.match(/^(.+?站)(?:出口)?([0-9A-Za-z]*)$/);
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!m || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      skipped++;
      console.warn(`略過無法解析的列：${line}`);
      continue;
    }
    const code = m[2] || (rawCode && rawCode !== '0' ? rawCode : '');
    const list = byStation.get(m[1]) ?? [];
    list.push({ code, lat, lng, accessible: accessible === '是' });
    byStation.set(m[1], list);
  }

  const stations: MrtStation[] = [...byStation.entries()]
    .map(([name, exits]) => ({
      name,
      slug: areaSlug(name),
      lat: round(exits.reduce((s, e) => s + e.lat, 0) / exits.length),
      lng: round(exits.reduce((s, e) => s + e.lng, 0) / exits.length),
      exits: exits.sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

  const slugs = new Set(stations.map((s) => s.slug));
  if (slugs.size !== stations.length) throw new Error('車站網址代碼重複');

  writeFileSync(OUT, JSON.stringify(stations, null, 1) + '\n', 'utf8');
  console.log(
    `✓ 已產生 ${OUT}：${stations.length} 站、${stations.reduce((s, x) => s + x.exits.length, 0)} 個出入口` +
      (skipped ? `（略過 ${skipped} 列）` : ''),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
