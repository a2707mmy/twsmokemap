// 各頁的標題與描述：建置時產生靜態頁（scripts/prerender.ts）與前端切換頁面時共用，確保一致。
//
// 用詞說明：Search Console 顯示使用者多半搜尋「吸煙區」「附近吸煙區」，
// 網站內文用正式的「吸菸區」，標題／描述同時涵蓋兩種寫法。

import type { SmokingArea } from './types';

export const SITE_URL = 'https://twsmokemap.vercel.app';
export const SITE_NAME = '台灣吸菸區地圖';

/** 目前資料僅涵蓋台北市（開放資料試點），用於標題與描述中的地名 */
export const CITY = '台北';

export interface PageMeta {
  title: string;
  description: string;
}

export const HOME_META: PageMeta = {
  title: `${SITE_NAME}｜找附近吸菸區・吸煙區（${CITY}）`,
  description: `找附近的吸菸區（吸煙區）：${CITY}市 200 多處政府指定吸菸區地圖，顯示開放時間、步行時間，一鍵 Google Maps 導航。也能回報煙味、查詢菸害防制規則。`,
};

export const PAGE_META = {
  report: {
    title: `回報煙味｜標記常聞到二手菸的地點｜${SITE_NAME}`,
    description:
      '常在某處聞到二手菸？在地圖上標記聞到煙味的地點與時段，形成煙味熱區，幫助大家避開二手菸，一起推動無菸城市。',
  },
  rules: {
    title: `吸菸規則｜哪裡禁菸？罰多少？菸害防制法重點｜${SITE_NAME}`,
    description:
      '依《菸害防制法》整理：哪些地方禁菸、室外吸菸區規定、未滿 20 歲與電子煙限制、在禁菸場所吸菸罰 2,000–10,000 元等重點與常見問答。',
  },
  contact: {
    title: `聯繫開發者｜${SITE_NAME}`,
    description: '對台灣吸菸區地圖有建議、發現資料錯誤或想合作？歡迎留言給開發者。',
  },
} satisfies Record<string, PageMeta>;

type AreaLike = Pick<SmokingArea, 'name' | 'address' | 'district' | 'note' | 'source'>;

/** 顯示用名稱：名稱本身已含「吸菸區／吸煙區」就不重複加 */
export function areaLabel(name: string): string {
  const n = name.trim();
  return /吸[菸煙]區$/.test(n) ? n : `${n} 吸菸區`;
}

/**
 * 官方資料的備註格式為「開放時間｜位置說明」（例：「24小時開放｜體育館後方停車場」）。
 * 使用者回報的備註是自由文字，不拆解。
 */
export function splitNote(area: Pick<AreaLike, 'note' | 'source'>): {
  hours: string | null;
  spot: string | null;
  other: string | null;
} {
  const note = area.note?.trim() || null;
  if (!note) return { hours: null, spot: null, other: null };
  if (area.source !== 'official') return { hours: null, spot: null, other: note };
  const [hours, ...rest] = note.split('｜');
  return { hours: hours.trim() || null, spot: rest.join('｜').trim() || null, other: null };
}

/** 單一吸菸區頁的標題與描述 */
export function areaMeta(area: AreaLike): PageMeta {
  const label = areaLabel(area.name);
  const district = area.district?.trim() || '';
  const place = `${CITY}${district}`;
  const { hours, spot, other } = splitNote(area);

  const parts = [`${label}位於${place}${area.address?.trim() ?? ''}（吸煙區）。`];
  if (hours) parts.push(`開放時間：${hours}。`);
  if (spot) parts.push(`位置：${spot}。`);
  if (other) parts.push(`${other}。`);
  parts.push('提供地圖位置、步行時間與 Google Maps 導航。');

  return {
    title: `${label}｜${place}｜${SITE_NAME}`,
    description: parts.join('').replace(/。。/g, '。'),
  };
}
