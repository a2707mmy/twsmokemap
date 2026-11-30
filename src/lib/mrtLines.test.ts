import stations from '../data/mrtStations.json';
import { distanceMeters } from './geo';
import { linesByStation, MRT_LINES, resolveStation } from './mrtLines';
import type { MrtStation } from './stations';

const all = stations as MrtStation[];

describe('捷運路線站序', () => {
  it('每個站名都對得上車站資料', () => {
    for (const line of MRT_LINES) {
      for (const key of line.segments.flat()) {
        expect(resolveStation(key, all), `${line.name.zh}：${key}`).toBeDefined();
      }
    }
  });

  it('相鄰兩站距離合理（順序寫錯會出現異常的長距離）', () => {
    for (const line of MRT_LINES) {
      for (const seg of line.segments) {
        for (let i = 1; i < seg.length; i++) {
          const a = resolveStation(seg[i - 1], all)!;
          const b = resolveStation(seg[i], all)!;
          const d = distanceMeters(a, b);
          expect(d, `${line.name.zh}：${seg[i - 1]} → ${seg[i]} 相距 ${Math.round(d)} 公尺`).toBeLessThan(3500);
        }
      }
    }
  });

  it('所有車站都在某條路線上', () => {
    const covered = linesByStation(all);
    const missing = all.filter((s) => !covered.has(s.slug)).map((s) => s.name);
    expect(missing).toEqual([]);
  });

  it('轉乘站有多條路線', () => {
    const covered = linesByStation(all);
    const taipei = all.find((s) => s.name === '台北車站')!;
    expect(covered.get(taipei.slug)!.map((l) => l.id).sort()).toEqual(['BL', 'R']);
  });
});
