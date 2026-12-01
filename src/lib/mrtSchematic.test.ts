import stations from '../data/mrtStations.json';
import { MRT_LINES, resolveStation } from './mrtLines';
import { routeOctilinear, SCHEMATIC_POS, stationCodes } from './mrtSchematic';
import type { MrtStation } from './stations';

const all = stations as MrtStation[];
const keys = [...new Set(MRT_LINES.flatMap((l) => l.segments.flat()))];

describe('簡化路線圖版面', () => {
  it('每一站都有位置，且版面上沒有兩站重疊', () => {
    for (const k of keys) expect(SCHEMATIC_POS[k], k).toBeDefined();
    const seen = new Map<string, string>();
    for (const [k, [x, y]] of Object.entries(SCHEMATIC_POS)) {
      const id = `${x},${y}`;
      expect(seen.get(id), `${k} 與 ${seen.get(id)} 位置相同`).toBeUndefined();
      seen.set(id, k);
    }
    expect(Object.keys(SCHEMATIC_POS).sort()).toEqual([...keys].sort());
  });

  it('相鄰兩站間距合理（不會擠在一起，也不會拉得太遠）', () => {
    for (const line of MRT_LINES) {
      for (const seg of line.segments) {
        for (let i = 1; i < seg.length; i++) {
          const [ax, ay] = SCHEMATIC_POS[seg[i - 1]];
          const [bx, by] = SCHEMATIC_POS[seg[i]];
          const d = Math.hypot(bx - ax, by - ay);
          expect(d, `${line.name.zh}：${seg[i - 1]} → ${seg[i]}`).toBeGreaterThanOrEqual(1.4);
          expect(d, `${line.name.zh}：${seg[i - 1]} → ${seg[i]}`).toBeLessThanOrEqual(6);
        }
      }
    }
  });

  it('畫線只走水平、垂直、45 度', () => {
    const octilinear = (a: number[], b: number[]) => {
      const dx = Math.abs(b[0] - a[0]);
      const dy = Math.abs(b[1] - a[1]);
      return dx < 1e-6 || dy < 1e-6 || Math.abs(dx - dy) < 1e-6;
    };
    for (const line of MRT_LINES) {
      for (const seg of line.segments) {
        for (let i = 1; i < seg.length; i++) {
          let prev = SCHEMATIC_POS[seg[i - 1]];
          for (const p of routeOctilinear(prev, SCHEMATIC_POS[seg[i]])) {
            expect(octilinear(prev, p), `${seg[i - 1]} → ${seg[i]}`).toBe(true);
            prev = p;
          }
        }
      }
    }
  });
});

describe('站號', () => {
  const codes = stationCodes(all);
  const of = (name: string) =>
    codes
      .get(resolveStation(name, all)!.slug)!
      .map((c) => c.code)
      .sort();

  it('與臺北捷運公開編號一致（抽查）', () => {
    expect(of('台北車站')).toEqual(['BL12', 'R10']);
    expect(of('南港展覽館')).toEqual(['BL23', 'BR24']);
    expect(of('大坪林')).toEqual(['G04', 'Y07']);
    expect(of('新北產業園區')).toEqual(['Y20']);
    expect(of('新北投')).toEqual(['R22A']);
    expect(of('小碧潭')).toEqual(['G03A']);
    expect(of('蘆洲')).toEqual(['O54']);
    expect(of('三重國小')).toEqual(['O50']);
    expect(of('迴龍')).toEqual(['O21']);
    expect(of('動物園')).toEqual(['BR01']);
    expect(of('淡水')).toEqual(['R28']);
    expect(of('頂埔')).toEqual(['BL01']);
  });

  it('每一站都有站號', () => {
    for (const s of all) expect(codes.get(s.slug)?.length, s.name).toBeGreaterThan(0);
  });
});
