// 臺北捷運路線與站序（畫簡化路線圖用）。
// 出入口座標開放資料沒有路線資訊，站序依臺北捷運路網整理；
// src/lib/mrtLines.test.ts 會檢查：每個站名都對得上車站資料、相鄰兩站距離合理、所有車站都有路線。
// 站名寫法對應 src/data/mrtStations.json：「淡水」代表「淡水站」，台北車站寫全名。

import type { Lang } from '../i18n/lang';
import type { MrtStation } from './stations';

export interface MrtLine {
  id: string;
  name: Record<Lang, string>;
  color: string;
  /** 依序的站名；支線另列一段（第一站為分岔站） */
  segments: string[][];
}

export const MRT_LINES: MrtLine[] = [
  {
    id: 'BR',
    name: { zh: '文湖線', ja: '文湖線', ko: '원후선' },
    color: '#c48c31',
    segments: [
      [
        '動物園', '木柵', '萬芳社區', '萬芳醫院', '辛亥', '麟光', '六張犁', '科技大樓', '大安',
        '忠孝復興', '南京復興', '中山國中', '松山機場', '大直', '劍南路', '西湖', '港墘', '文德',
        '內湖', '大湖公園', '葫洲', '東湖', '南港軟體園區', '南港展覽館',
      ],
    ],
  },
  {
    id: 'R',
    name: { zh: '淡水信義線', ja: '淡水信義線', ko: '단수이신이선' },
    color: '#e3002c',
    segments: [
      [
        '廣慈/奉天宮', '象山', '台北101/世貿', '信義安和', '大安', '大安森林公園', '東門', '中正紀念堂',
        '台大醫院', '台北車站', '中山', '雙連', '民權西路', '圓山', '劍潭', '士林', '芝山', '明德',
        '石牌', '唭哩岸', '奇岩', '北投', '復興崗', '忠義', '關渡', '竹圍', '紅樹林', '淡水',
      ],
      ['北投', '新北投'],
    ],
  },
  {
    id: 'G',
    name: { zh: '松山新店線', ja: '松山新店線', ko: '쑹산신뎬선' },
    color: '#008659',
    segments: [
      [
        '新店', '新店區公所', '七張', '大坪林', '景美', '萬隆', '公館', '台電大樓', '古亭',
        '中正紀念堂', '小南門', '西門', '北門', '中山', '松江南京', '南京復興', '台北小巨蛋',
        '南京三民', '松山',
      ],
      ['七張', '小碧潭'],
    ],
  },
  {
    id: 'O',
    name: { zh: '中和新蘆線', ja: '中和新蘆線', ko: '중허신루선' },
    color: '#f08c00', // 官方為橘黃色，略加深以便與環狀線（黃）區分
    segments: [
      [
        '南勢角', '景安', '永安市場', '頂溪', '古亭', '東門', '忠孝新生', '松江南京', '行天宮',
        '中山國小', '民權西路', '大橋頭', '台北橋', '菜寮', '三重', '先嗇宮', '頭前庄', '新莊',
        '輔大', '丹鳳', '迴龍',
      ],
      ['大橋頭', '三重國小', '三和國中', '徐匯中學', '三民高中', '蘆洲'],
    ],
  },
  {
    id: 'BL',
    name: { zh: '板南線', ja: '板南線', ko: '반난선' },
    color: '#0070bd',
    segments: [
      [
        '頂埔', '永寧', '土城', '海山', '亞東醫院', '府中', '板橋', '新埔', '江子翠', '龍山寺',
        '西門', '台北車站', '善導寺', '忠孝新生', '忠孝復興', '忠孝敦化', '國父紀念館', '市政府',
        '永春', '後山埤', '昆陽', '南港', '南港展覽館',
      ],
    ],
  },
  {
    id: 'Y',
    name: { zh: '環狀線', ja: '環状線', ko: '환상선' },
    color: '#f5d000',
    segments: [
      [
        '大坪林', '十四張', '秀朗橋', '景平', '景安', '中和', '橋和', '中原', '板新', '板橋',
        '新埔民生', '頭前庄', '幸福', '新北產業園區',
      ],
    ],
  },
];

/** 路線站名 → 車站資料（「淡水」對應「淡水站」） */
export function resolveStation(key: string, stations: MrtStation[]): MrtStation | undefined {
  return stations.find((s) => s.name === key || s.name === `${key}站`);
}

/** 每個車站經過哪些路線（轉乘站會有多條） */
export function linesByStation(stations: MrtStation[]): Map<string, MrtLine[]> {
  const map = new Map<string, MrtLine[]>();
  for (const line of MRT_LINES) {
    for (const key of new Set(line.segments.flat())) {
      const st = resolveStation(key, stations);
      if (!st) continue;
      const list = map.get(st.slug) ?? [];
      if (!list.includes(line)) list.push(line);
      map.set(st.slug, list);
    }
  }
  return map;
}
