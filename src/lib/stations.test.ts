import stations from '../data/mrtStations.json';
import { parseRoute, stationPath } from './routes';
import { stationMeta } from './seo';
import {
  exitLabel,
  fromExitText,
  hasStationPage,
  nearbyAreas,
  STATION_PAGE_MAX_M,
  STATION_RADIUS_M,
  stationLabel,
  stationsNearArea,
  type MrtStation,
} from './stations';

const all = stations as MrtStation[];
const taipei = all.find((s) => s.name === '台北車站')!;

describe('捷運站資料', () => {
  it('匯入的車站資料完整、代碼不重複', () => {
    expect(all.length).toBeGreaterThan(100);
    expect(new Set(all.map((s) => s.slug)).size).toBe(all.length);
    for (const s of all) {
      expect(s.exits.length, s.name).toBeGreaterThan(0);
      expect(s.lat).toBeGreaterThan(24.9);
      expect(s.lat).toBeLessThan(25.3);
      expect(s.lng).toBeGreaterThan(121.3);
      expect(s.lng).toBeLessThan(121.7);
    }
    expect(taipei.exits.map((e) => e.code)).toEqual(['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8']);
  });
});

describe('車站附近的吸菸區', () => {
  const near = { name: '近', lat: taipei.exits[0].lat + 0.0005, lng: taipei.exits[0].lng };
  const mid = { name: '中', lat: taipei.lat + 0.005, lng: taipei.lng };
  const far = { name: '遠', lat: taipei.lat + 0.05, lng: taipei.lng };

  it('依「最近出口」的距離排序，超過範圍的不列入', () => {
    const list = nearbyAreas(taipei, [far, mid, near]);
    expect(list.map((x) => x.area.name)).toEqual(['近', '中']);
    expect(list[0].exit?.code).toBe('M1');
    expect(list.every((x) => x.distance <= STATION_RADIUS_M)).toBe(true);
  });

  it('最近的吸菸區在步行約 10 分鐘內才產生車站頁', () => {
    expect(hasStationPage(nearbyAreas(taipei, [near]))).toBe(true);
    expect(hasStationPage(nearbyAreas(taipei, [far]))).toBe(false);
  });
});

describe('車站文字', () => {
  it('各語言的站名都用繁體中文原名', () => {
    expect(stationLabel('台北車站')).toBe('台北車站');
    expect(stationLabel('西門站')).toBe('西門站');
  });

  it('出口與步行文字', () => {
    expect(exitLabel('M3', 'zh')).toBe('M3 出口');
    expect(exitLabel('2', 'zh')).toBe('2 號出口');
    expect(exitLabel('2', 'ja')).toBe('2番出口');
    expect(exitLabel('', 'ja')).toBe('出口');
    const exit = { code: 'M3', lat: 0, lng: 0, accessible: true };
    expect(fromExitText(exit, '步行約 3 分鐘', 'zh')).toBe('從 M3 出口步行約 3 分鐘');
    expect(fromExitText(exit, '徒歩約 3 分', 'ja')).toBe('M3出口から徒歩約 3 分');
    expect(fromExitText(null, '步行約 3 分鐘', 'zh')).toBe('從出口步行約 3 分鐘');
  });

  it('車站頁標題以「站名吸菸區・吸煙區」開頭（對應常見搜尋）', () => {
    const nearby = nearbyAreas(taipei, [{ name: '臺北車站東側廣場', lat: taipei.lat, lng: taipei.lng + 0.001 }]);
    const zh = stationMeta(taipei, nearby, 'zh');
    expect(zh.title.startsWith('台北車站吸菸區・吸煙區｜')).toBe(true);
    expect(zh.description).toContain('臺北車站東側廣場');
    expect(stationMeta(taipei, nearby, 'ja').title.startsWith('台北駅 喫煙所｜')).toBe(true);
    expect(stationMeta(taipei, nearby, 'ja').description.startsWith('台北車站周辺の喫煙所')).toBe(true);
    expect(() => stationMeta(taipei, [], 'zh')).toThrow();
  });

  it('車站網址', () => {
    expect(stationPath(taipei.slug)).toBe(`/station/${taipei.slug}`);
    expect(parseRoute(`/ja/station/${taipei.slug}`)).toEqual({
      lang: 'ja',
      tab: 'stations',
      areaSlug: null,
      stationSlug: taipei.slug,
    });
    expect(parseRoute('/stations')).toEqual({ lang: 'zh', tab: 'stations', areaSlug: null, stationSlug: null });
  });
});

describe('吸菸區頁的附近捷運站', () => {
  it('台北車站東側廣場：最近的是台北車站，最多 2 站、都在步行約 10 分鐘內', () => {
    const near = stationsNearArea({ lat: 25.047989, lng: 121.518077 }, all);
    expect(near[0].station.name).toBe('台北車站');
    expect(near.length).toBeLessThanOrEqual(2);
    for (const n of near) expect(n.distance).toBeLessThanOrEqual(STATION_PAGE_MAX_M);
    // 這個距離內的車站必定有車站頁
    for (const n of near) expect(hasStationPage(nearbyAreas(n.station, [{ lat: 25.047989, lng: 121.518077 }]))).toBe(true);
  });

  it('離捷運站很遠的地點（陽明山擎天崗）：沒有附近捷運站', () => {
    expect(stationsNearArea({ lat: 25.16647, lng: 121.57381 }, all)).toEqual([]);
  });

  it('車站頁中文標題：站名與「吸菸區・吸煙區」相連，對應「中山站吸煙區」這類搜尋', () => {
    const area = { name: '測試吸菸區', lat: taipei.lat, lng: taipei.lng };
    const m = stationMeta(taipei, nearbyAreas(taipei, [area]), 'zh');
    expect(m.title.startsWith('台北車站吸菸區・吸煙區｜附近 1 處')).toBe(true);
  });
});
