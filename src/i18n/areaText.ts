// 吸菸區資料（來自台北市開放資料，只有中文）在日文版的呈現方式：
// - 名稱、地址保留原文：與現場告示牌、Google 地圖一致，日本使用者也大多讀得懂漢字
// - 行政區：轉成日文寫法（區→区 等）
// - 開放時間：資料只有十幾種寫法，逐一翻譯；未收錄的寫法用規則轉換常見字詞
// - 位置說明：逐筆翻譯（src/i18n/spotJa.ts），畫面上同時附原文（現地表記）方便對照現場

import type { Lang } from './lang';
import { SPOT_JA } from './spotJa';

const DISTRICT_JA: Record<string, string> = {
  萬華區: '万華区',
  內湖區: '内湖区',
};

export function districtName(district: string | null | undefined, lang: Lang): string {
  const d = district?.trim() ?? '';
  if (lang === 'zh' || !d) return d;
  return DISTRICT_JA[d] ?? d.replace(/區$/, '区');
}

/** 開放時間（官方資料的「｜」前半段）的日文翻譯 */
const HOURS_JA: Record<string, string> = {
  '24小時開放': '24時間利用可',
  '週一至週五07:00-19:00，例假日及國定假日不開放': '月〜金 07:00〜19:00（土日・祝日は利用不可）',
  '週日-週四:11:00-21:30/週五、六:11:00-22:00(清潔關閉時間14:00-16:30)':
    '日〜木 11:00〜21:30／金・土 11:00〜22:00（清掃のため 14:00〜16:30 は閉鎖）',
  '週日至週四11:00-20:00週五至週六11:00-21:00': '日〜木 11:00〜20:00／金・土 11:00〜21:00',
  '周一至周五09:00-18:00': '月〜金 09:00〜18:00',
};

const DAY: Record<string, string> = { 一: '月', 二: '火', 三: '水', 四: '木', 五: '金', 六: '土', 日: '日' };

export function hoursText(hours: string | null | undefined, lang: Lang): string {
  const h = hours?.trim() ?? '';
  if (lang === 'zh' || !h) return h;
  if (HOURS_JA[h]) return HOURS_JA[h];
  // 未收錄的寫法：轉換常見字詞，時間數字保留
  return h
    .replace(/24小時開放/g, '24時間利用可')
    .replace(/[週周]([一二三四五六日])\s*(?:至|-|~|～)\s*[週周]([一二三四五六日])/g, (_, a, b) => `${DAY[a]}〜${DAY[b]} `)
    .replace(/[週周]([一二三四五六日])/g, (_, a) => DAY[a])
    .replace(/例假日及國定假日不開放/g, '（土日・祝日は利用不可）')
    .replace(/不開放/g, '利用不可')
    .replace(/(\d)\s*[-~～]\s*(\d)/g, '$1〜$2')
    .replace(/，/g, '、');
}

/** 位置說明的日文翻譯；沒有翻譯（資料更新後新增或改寫的說明）時回傳 null，畫面改顯示原文 */
export function spotText(spot: string | null | undefined, lang: Lang): string | null {
  const s = spot?.trim() ?? '';
  if (!s) return null;
  if (lang === 'zh') return s;
  return SPOT_JA[s] ?? null;
}
