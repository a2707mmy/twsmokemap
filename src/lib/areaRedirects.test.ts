// 官方資料更新時，改名或取消的吸菸區舊網址要永久轉址（src/data/areaRedirects.json → vercel.json），
// 已被 Google 收錄的舊網址才不會變成 404。

import { readFileSync } from 'node:fs';
import officialAreas from '../data/officialAreas.json';
import redirects from '../data/areaRedirects.json';
import { areaSlug } from './slug';

const live = new Set(officialAreas.map((a) => areaSlug(a.name)));
const table = Object.entries(redirects as Record<string, string>);
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  redirects: { source: string; destination: string; permanent: boolean }[];
};

describe('舊吸菸區網址轉址', () => {
  it('舊網址都已不存在、目的地都是現存的吸菸區', () => {
    expect(table.length).toBeGreaterThan(0);
    for (const [from, to] of table) {
      expect(live.has(from), `舊網址 ${from} 仍是現存吸菸區`).toBe(false);
      expect(live.has(to), `${from} 轉到不存在的 ${to}`).toBe(true);
    }
  });

  it('改名的地點轉到新名稱（例：天母SOGO百貨 → 遠東SOGO台北天母店）', () => {
    expect((redirects as Record<string, string>)[areaSlug('天母SOGO百貨')]).toBe(areaSlug('遠東SOGO台北天母店'));
  });

  it('vercel.json 對中、日、韓三種網址都設定永久轉址', () => {
    for (const [from, to] of table) {
      for (const p of ['', '/ja', '/ko']) {
        expect(vercel.redirects).toContainEqual({
          source: `${p}/area/${from}`,
          destination: `${p}/area/${to}`,
          permanent: true,
        });
      }
    }
    expect(vercel.redirects).toHaveLength(table.length * 3);
  });
});
