// 韓文版：網址、介面文字、吸菸區資料的韓文呈現、車站名稱

import { readFileSync } from 'node:fs';
import { parseSeedSql } from '../../scripts/seed';
import stations from '../data/mrtStations.json';
import { districtName, hoursText, spotText } from '../i18n/areaText';
import { DICT } from '../i18n/dict';
import { SPOT_JA } from '../i18n/spotJa';
import { SPOT_KO } from '../i18n/spotKo';
import { STATION_KO } from '../i18n/stationKo';
import { formatWalk } from './geo';
import { detectBrowserEnv, locationSteps } from './platform';
import { areaPath, parseRoute, stationPath, tabPath } from './routes';
import { areaLabel, areaMeta, HOME_META, PAGE_META, splitNote } from './seo';
import { exitLabel, fromExitText, stationLabel } from './stations';

/** 譯文裡不該出現的中文用語（專有名詞的路名、店名保留原文，不在此列） */
const ZH_LEFTOVER = /停車場|旁|人行道|廁所|樓層|對面|轉角|格位|機車|捷運|出口|後方|左側|右側/;

const areas = parseSeedSql(readFileSync('supabase/seed-taipei.sql', 'utf8'));

describe('韓文版網址', () => {
  it('/ko 前綴解析為韓文', () => {
    expect(parseRoute('/ko')).toEqual({ lang: 'ko', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ko/')).toEqual({ lang: 'ko', tab: 'find', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ko/rules')).toEqual({ lang: 'ko', tab: 'rules', areaSlug: null, stationSlug: null });
    expect(parseRoute('/ko/area/12ppp3v')).toEqual({ lang: 'ko', tab: 'find', areaSlug: '12ppp3v', stationSlug: null });
    expect(parseRoute('/ko/station/ejjogd')).toEqual({ lang: 'ko', tab: 'stations', areaSlug: null, stationSlug: 'ejjogd' });
    // /korea 之類不是韓文前綴
    expect(parseRoute('/korea')).toEqual({ lang: 'zh', tab: 'find', areaSlug: null, stationSlug: null });
  });

  it('產生韓文網址', () => {
    expect(tabPath('find', 'ko')).toBe('/ko');
    expect(tabPath('rules', 'ko')).toBe('/ko/rules');
    expect(areaPath('abc', 'ko')).toBe('/ko/area/abc');
    expect(stationPath('abc', 'ko')).toBe('/ko/station/abc');
  });
});

describe('韓文介面文字', () => {
  it('沒有殘留中文介面用語', () => {
    const ko = JSON.stringify(DICT.ko);
    for (const zhOnly of ['吸菸區', '回報', '關閉', '定位', '送出', '喫煙所']) expect(ko).not.toContain(zhOnly);
  });

  it('首頁與各頁標題用韓國人常搜尋的詞', () => {
    expect(HOME_META.ko.title).toMatch(/흡연구역/);
    expect(HOME_META.ko.title).toMatch(/타이베이/);
    expect(PAGE_META.ko.rules.title).toMatch(/벌금/);
  });
});

describe('吸菸區資料的韓文呈現', () => {
  it('台北市 12 個行政區都有韓文', () => {
    for (const d of new Set(areas.map((a) => a.district).filter((d): d is string => !!d))) {
      expect(districtName(d, 'ko'), d).toMatch(/^[가-힣]+구$/);
    }
    expect(districtName('信義區', 'ko')).toBe('신이구');
  });

  it('正式資料的每一種開放時間都翻成韓文', () => {
    const hours = new Set(areas.map((a) => splitNote(a).hours).filter((h): h is string => !!h));
    for (const h of hours) {
      const ko = hoursText(h, 'ko');
      expect(ko, `「${h}」→「${ko}」`).not.toMatch(/[週周]|小時|開放|清潔|關閉|國定|～/);
    }
    expect(hoursText('24小時開放', 'ko')).toBe('24시간 이용 가능');
    expect(hoursText('08:00-24:00', 'ko')).toBe('08:00~24:00');
    expect(hoursText('週一至週三08:00-12:00', 'ko')).toBe('월~수 08:00~12:00');
  });

  it('正式資料的每一筆位置說明都有韓文翻譯，且沒有殘留中文用語', () => {
    const spots = new Set(areas.map((a) => splitNote(a).spot).filter((s): s is string => !!s));
    expect(spots.size).toBeGreaterThan(150);
    for (const s of spots) {
      const ko = spotText(s, 'ko');
      expect(ko, `「${s}」沒有韓文翻譯`).toBeTruthy();
      expect(ko, `「${s}」→「${ko}」`).toMatch(/[가-힣]|^[\w\s()·-]+$/);
      expect(ko, `「${s}」→「${ko}」`).not.toMatch(ZH_LEFTOVER);
    }
    // 與日文翻譯是同一份原文
    expect(Object.keys(SPOT_KO).sort()).toEqual(Object.keys(SPOT_JA).sort());
    expect(spotText('不存在的說明', 'ko')).toBeNull();
  });

  it('吸菸區頁的韓文標題與描述', () => {
    const m = areaMeta(
      { name: '臺北市市政大樓1', address: '市府路1號', district: '信義區', source: 'official', note: '24小時開放｜3樓北區露臺' },
      'ko',
    );
    expect(m.title).toBe('臺北市市政大樓1 흡연구역 | 타이베이 신이구 | 대만 흡연구역 지도');
    expect(m.description).toContain('이용 시간: 24시간 이용 가능');
    expect(m.description).toContain('위치: 3층 북쪽 테라스');
    expect(areaLabel('臺北體育館', 'ko')).toBe('臺北體育館 흡연구역');
    expect(areaLabel('A棟吸菸區', 'ko')).toBe('A棟吸菸區');
  });
});

describe('韓文車站名稱與步行文字', () => {
  it('每個捷運站都有韓文站名', () => {
    for (const s of stations) expect(STATION_KO[s.name], s.name).toMatch(/[가-힣]/);
    expect(Object.keys(STATION_KO).length).toBe(stations.length);
  });

  it('站名、出口與步行時間', () => {
    expect(stationLabel('台北車站', 'ko')).toBe('타이베이역');
    expect(stationLabel('西門站', 'ko')).toBe('시먼역');
    expect(exitLabel('1', 'ko')).toBe('1번 출구');
    expect(exitLabel('M3', 'ko')).toBe('M3 출구');
    expect(exitLabel('', 'ko')).toBe('출구');
    expect(formatWalk(400, 'ko')).toBe('도보 약 5분');
    expect(formatWalk(50, 'ko')).toBe('도보 1분 이내');
    expect(formatWalk(5000, 'ko')).toBe('5.0km');
    expect(fromExitText({ code: 'M3', lat: 0, lng: 0, accessible: true }, '도보 약 3분', 'ko')).toBe(
      'M3 출구에서 도보 약 3분',
    );
  });

  it('定位步驟有韓文，且認得韓國常用 App 的內建瀏覽器', () => {
    expect(locationSteps('ios-safari', 'ko').steps[0]).toMatch(/웹 사이트 설정/);
    expect(detectBrowserEnv('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) KAKAOTALK 10.4.5')).toBe('in-app');
    expect(detectBrowserEnv('Mozilla/5.0 (Linux; Android 14) NAVER(inapp; search; 2000; 12.0.1)')).toBe('in-app');
  });
});
