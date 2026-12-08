// 資料庫拿不到資料時，改用打包的官方吸菸區備份（src/data/officialAreas.json）。
// 這是 Search Console「頁面會重新導向」的修正：Googlebot 執行網頁時若拿不到資料庫資料，
// 吸菸區頁原本會被判定「找不到」而改回首頁網址。

import { areaSlug } from './slug';
import officialAreas from '../data/officialAreas.json';

const rpc = vi.fn();

vi.mock('./config', async (orig) => ({ ...(await orig<typeof import('./config')>()), HAS_SUPABASE: true }));
vi.mock('./supabase', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));

const TAIPEI = { lat: 25.0375, lng: 121.5637 };

describe('資料庫失敗時改用官方吸菸區備份', () => {
  beforeEach(() => rpc.mockReset());

  it('資料庫正常：用資料庫的資料', async () => {
    rpc.mockResolvedValue({ data: [{ id: 'db-1', name: '資料庫的吸菸區' }], error: null });
    const { fetchAllAreas } = await import('./data');
    const list = await fetchAllAreas(TAIPEI);
    expect(list.map((a) => a.id)).toEqual(['db-1']);
  });

  it('資料庫回錯誤：改用備份，官方吸菸區全部都在', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });
    const { fetchAllAreas } = await import('./data');
    const list = await fetchAllAreas(TAIPEI);
    expect(list.length).toBe(officialAreas.length);
    expect(list.every((a) => a.id.startsWith('seed:'))).toBe(true);
    // 依距離排序，且吸菸區頁的網址代碼找得到對應地點（不會被判定找不到）
    expect(list[0].distance_m!).toBeLessThanOrEqual(list[1].distance_m!);
    expect(list.some((a) => areaSlug(a.name) === '1cqg4pr')).toBe(true);
  });

  // 實際等 4 秒逾時。請求最後一定要讓它結束：永遠沒回應的 Promise 會讓 Vitest 卡住結束不了
  it('資料庫一直沒回應：逾時後改用備份', { timeout: 10000 }, async () => {
    let release!: (v: unknown) => void;
    rpc.mockReturnValue(new Promise((r) => (release = r)));
    const { fetchAllAreas } = await import('./data');
    try {
      const list = await fetchAllAreas(TAIPEI);
      expect(list.length).toBe(officialAreas.length);
    } finally {
      release({ data: [], error: null }); // 不論成敗都讓請求結束，不留下未完成的工作（否則 Vitest 會卡住）
    }
  });

  it('備份資料無法投票（不送出必定失敗的請求）', async () => {
    const { upvoteArea } = await import('./data');
    await expect(upvoteArea('seed:12ppp3v')).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
});
