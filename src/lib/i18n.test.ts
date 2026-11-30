import { readFileSync } from 'node:fs';
import { parseSeedSql } from '../../scripts/seed';
import { districtName, hoursText, spotText } from '../i18n/areaText';
import { DICT } from '../i18n/dict';
import { formatWalk } from './geo';
import { locationSteps } from './platform';
import { areaPath, parseRoute, tabPath } from './routes';
import { areaLabel, areaMeta, HOME_META, PAGE_META, splitNote } from './seo';

describe('日文版網址', () => {
  it('/ja 前綴解析為日文', () => {
    expect(parseRoute('/ja')).toEqual({ lang: 'ja', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ja/')).toEqual({ lang: 'ja', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ja/rules')).toEqual({ lang: 'ja', tab: 'rules', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ja/area/12ppp3v')).toEqual({ lang: 'ja', tab: 'find', areaSlug: '12ppp3v', stationSlug: null });
    // /jazz 之類不是日文前綴
    expect(parseRoute('/jazz')).toEqual({ lang: 'zh', tab: 'find', areaSlug: null, stationSlug: null });
  });

  it('產生各語言的路徑', () => {
    expect(tabPath('find', 'ja')).toBe('/ja');
    expect(tabPath('rules', 'ja')).toBe('/ja/rules');
    expect(tabPath('rules')).toBe('/rules');
    expect(areaPath('abc', 'ja')).toBe('/ja/area/abc');
    expect(areaPath('abc')).toBe('/area/abc');
  });
});

describe('日文文字', () => {
  it('日文字典沒有殘留中文介面用語（抽查）', () => {
    const ja = JSON.stringify(DICT.ja);
    for (const zhOnly of ['吸菸區', '回報', '關閉', '定位', '送出']) expect(ja).not.toContain(zhOnly);
  });

  it('首頁標題含日本使用者的搜尋用語', () => {
    expect(HOME_META.ja.title).toMatch(/喫煙所/);
    expect(HOME_META.ja.title).toMatch(/台北/);
    expect(PAGE_META.ja.rules.title).toMatch(/罰金/);
  });

  it('行政區轉日文寫法', () => {
    expect(districtName('信義區', 'ja')).toBe('信義区');
    expect(districtName('萬華區', 'ja')).toBe('万華区');
    expect(districtName('內湖區', 'ja')).toBe('内湖区');
    expect(districtName('信義區', 'zh')).toBe('信義區');
  });

  it('正式資料的每一種開放時間都翻成日文（不殘留中文字詞）', () => {
    const areas = parseSeedSql(readFileSync('supabase/seed-taipei.sql', 'utf8'));
    const hours = new Set(areas.map((a) => splitNote(a).hours).filter((h): h is string => !!h));
    for (const h of hours) {
      const ja = hoursText(h, 'ja');
      expect(ja, `「${h}」→「${ja}」`).not.toMatch(/[週周]|小時|開放|清潔|關閉|國定/);
    }
    expect(hoursText('24小時開放', 'ja')).toBe('24時間利用可');
    expect(hoursText('08:00-24:00', 'ja')).toBe('08:00〜24:00');
    expect(hoursText('24小時開放', 'zh')).toBe('24小時開放');
  });

  it('正式資料的每一筆位置說明都有日文翻譯，且沒有殘留中文用語', () => {
    const areas = parseSeedSql(readFileSync('supabase/seed-taipei.sql', 'utf8'));
    const spots = new Set(areas.map((a) => splitNote(a).spot).filter((s): s is string => !!s));
    expect(spots.size).toBeGreaterThan(150);
    for (const s of spots) {
      const ja = spotText(s, 'ja');
      expect(ja, `「${s}」沒有日文翻譯`).toBeTruthy();
      expect(ja, `「${s}」→「${ja}」`).not.toMatch(/停車場|旁|人行道|廁所|樓|對面|轉角|格位|機車|捷運/);
    }
    expect(spotText('3樓北區露臺', 'ja')).toBe('3階 北側のテラス');
    expect(spotText('不存在的說明', 'ja')).toBeNull();
    expect(spotText('3樓北區露臺', 'zh')).toBe('3樓北區露臺');
  });

  it('吸菸區頁的日文標題與描述', () => {
    const m = areaMeta(
      { name: '臺北市市政大樓1', address: '市府路1號', district: '信義區', source: 'official', note: '24小時開放｜3樓北區露臺' },
      'ja',
    );
    expect(m.title).toBe('臺北市市政大樓1 喫煙所｜台北・信義区｜台湾喫煙所マップ');
    expect(m.description).toContain('利用時間：24時間利用可');
    expect(m.description).toContain('場所：3階 北側のテラス');
    expect(areaLabel('臺北體育館', 'ja')).toBe('臺北體育館 喫煙所');
  });

  it('步行時間與定位步驟有日文', () => {
    expect(formatWalk(400, 'ja')).toBe('徒歩約 5 分');
    expect(formatWalk(50, 'ja')).toBe('徒歩 1 分以内');
    expect(locationSteps('ios-safari', 'ja').steps[0]).toMatch(/Webサイトの設定/);
    expect(locationSteps('ios-safari').steps[0]).toMatch(/網站設定/);
  });
});
