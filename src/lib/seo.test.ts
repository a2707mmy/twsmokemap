import { readFileSync } from 'node:fs';
import { parseSeedSql } from '../../scripts/seed';
import { parseRoute } from './routes';
import { areaLabel, areaMeta, HOME_META, splitNote } from './seo';
import { areaSlug } from './slug';

describe('areaSlug', () => {
  it('同名稱永遠得到相同、純英數的代碼（網址不可隨版本改變）', () => {
    expect(areaSlug('臺北市市政大樓1')).toBe('12ppp3v');
    expect(areaSlug('  臺北市市政大樓1 ')).toBe('12ppp3v');
    expect(areaSlug('臺北市市政大樓2')).toMatch(/^[a-z0-9]+$/);
    expect(areaSlug('臺北市市政大樓2')).not.toBe(areaSlug('臺北市市政大樓1'));
  });

  it('正式資料的不同名稱不會撞到同一個代碼', () => {
    const areas = parseSeedSql(readFileSync('supabase/seed-taipei.sql', 'utf8'));
    expect(areas.length).toBeGreaterThan(100);
    const names = new Set(areas.map((a) => a.name));
    const slugs = new Set([...names].map(areaSlug));
    expect(slugs.size).toBe(names.size);
  });
});

describe('parseRoute', () => {
  it('對應各分頁', () => {
    expect(parseRoute('/')).toEqual({ lang: 'zh', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/rules')).toEqual({ lang: 'zh', tab: 'rules', areaSlug: null, stationSlug: null });
    expect(parseRoute('/rules/')).toEqual({ lang: 'zh', tab: 'rules', areaSlug: null, stationSlug: null });
    expect(parseRoute('/report')).toEqual({ lang: 'zh', tab: 'report', areaSlug: null, stationSlug: null });
    expect(parseRoute('/contact')).toEqual({ lang: 'zh', tab: 'contact', areaSlug: null, stationSlug: null });
  });

  it('吸菸區網址進入找吸菸區並帶代碼', () => {
    expect(parseRoute('/area/12ppp3v')).toEqual({ lang: 'zh', tab: 'find', areaSlug: '12ppp3v', stationSlug: null });
  });

  it('未知網址回到找吸菸區', () => {
    expect(parseRoute('/nope')).toEqual({ lang: 'zh', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/area/<script>')).toEqual({ lang: 'zh', tab: 'find', areaSlug: null, stationSlug: null });
  });
});

describe('seo 文字', () => {
  const official = {
    name: '臺北市市政大樓1',
    address: '市府路1號',
    district: '信義區',
    source: 'official' as const,
    note: '週一至週五07:00-19:00｜3樓北區露臺',
  };

  it('首頁標題涵蓋「吸菸區」與使用者常搜的「吸煙區」「附近」', () => {
    expect(HOME_META.zh.title).toMatch(/吸菸區/);
    expect(HOME_META.zh.title).toMatch(/吸煙區/);
    expect(HOME_META.zh.title).toMatch(/附近/);
  });

  it('名稱已含吸菸區時不重複', () => {
    expect(areaLabel('台北車站東三門外吸菸區')).toBe('台北車站東三門外吸菸區');
    expect(areaLabel('臺北體育館')).toBe('臺北體育館 吸菸區');
  });

  it('官方備註拆成開放時間與位置；使用者備註不拆', () => {
    expect(splitNote(official)).toEqual({ hours: '週一至週五07:00-19:00', spot: '3樓北區露臺', other: null });
    expect(splitNote({ source: 'user', note: '後門｜樓梯旁' })).toEqual({ hours: null, spot: null, other: '後門｜樓梯旁' });
    expect(splitNote({ source: 'official', note: null })).toEqual({ hours: null, spot: null, other: null });
  });

  it('吸菸區頁的標題與描述', () => {
    const m = areaMeta(official);
    expect(m.title).toBe('臺北市市政大樓1 吸菸區｜台北信義區｜台灣吸菸區地圖');
    expect(m.description).toContain('市府路1號');
    expect(m.description).toContain('吸煙區');
    expect(m.description).toContain('開放時間：週一至週五07:00-19:00');
    expect(m.description).toContain('位置：3樓北區露臺');
  });
});
