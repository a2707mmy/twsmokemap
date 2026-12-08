// 吸菸區資料（來自台北市開放資料，只有中文）在日文版、韓文版的呈現方式：
// - 名稱、地址保留原文：與現場告示牌、Google 地圖一致（日本使用者大多讀得懂漢字；
//   韓國使用者則靠地圖與步行導航，名稱原文方便對照現場）
// - 行政區：日文轉成日文寫法（區→区 等），韓文用韓文音譯（信義區 → 신이구）
// - 開放時間：資料只有十幾種寫法，逐一翻譯；未收錄的寫法用規則轉換常見字詞
// - 位置說明：逐筆翻譯（src/i18n/spotJa.ts、spotKo.ts），畫面上同時附原文（現地表記）方便對照現場

import type { Lang } from './lang';
import { SPOT_JA } from './spotJa';
import { SPOT_KO } from './spotKo';

const DISTRICT_JA: Record<string, string> = {
  萬華區: '万華区',
  內湖區: '内湖区',
};

/** 台北市 12 個行政區的韓文寫法 */
const DISTRICT_KO: Record<string, string> = {
  中正區: '중정구',
  大同區: '다퉁구',
  中山區: '중산구',
  松山區: '쑹산구',
  大安區: '다안구',
  萬華區: '완화구',
  信義區: '신이구',
  士林區: '스린구',
  北投區: '베이터우구',
  內湖區: '네이후구',
  南港區: '난강구',
  文山區: '원산구',
};

export function districtName(district: string | null | undefined, lang: Lang): string {
  const d = district?.trim() ?? '';
  if (lang === 'zh' || !d) return d;
  if (lang === 'ko') return DISTRICT_KO[d] ?? d;
  return DISTRICT_JA[d] ?? d.replace(/區$/, '区');
}

/** 開放時間（官方資料的「｜」前半段）的翻譯 */
const HOURS: Record<Exclude<Lang, 'zh'>, Record<string, string>> = {
  ja: {
    '24小時開放': '24時間利用可',
    '週一至週五07:00-19:00，例假日及國定假日不開放': '月〜金 07:00〜19:00（土日・祝日は利用不可）',
    '週日-週四:11:00-21:30/週五、六:11:00-22:00(清潔關閉時間14:00-16:30)':
      '日〜木 11:00〜21:30／金・土 11:00〜22:00（清掃のため 14:00〜16:30 は閉鎖）',
    '週日至週四11:00-20:00週五至週六11:00-21:00': '日〜木 11:00〜20:00／金・土 11:00〜21:00',
    '周一至周五09:00-18:00': '月〜金 09:00〜18:00',
    '24小時': '24時間利用可',
    '依本館開館時間開放': '館の開館時間内のみ利用可',
    '開館日09:30-16:30': '開館日 09:30〜16:30',
    '開園日09:00-17:00': '開園日 09:00〜17:00',
    '周日至周四:08:00-24:00/周五至周六:08:00-凌晨03:00': '日〜木 08:00〜24:00／金・土 08:00〜翌03:00',
  },
  ko: {
    '24小時開放': '24시간 이용 가능',
    '週一至週五07:00-19:00，例假日及國定假日不開放': '월~금 07:00~19:00 (주말·공휴일 이용 불가)',
    '週日-週四:11:00-21:30/週五、六:11:00-22:00(清潔關閉時間14:00-16:30)':
      '일~목 11:00~21:30 / 금·토 11:00~22:00 (청소로 14:00~16:30 폐쇄)',
    '週日至週四11:00-20:00週五至週六11:00-21:00': '일~목 11:00~20:00 / 금·토 11:00~21:00',
    '周一至周五09:00-18:00': '월~금 09:00~18:00',
    '24小時': '24시간 이용 가능',
    '依本館開館時間開放': '건물 개관 시간에만 이용 가능',
    '開館日09:30-16:30': '개관일 09:30~16:30',
    '開園日09:00-17:00': '개원일 09:00~17:00',
    '周日至周四:08:00-24:00/周五至周六:08:00-凌晨03:00': '일~목 08:00~24:00 / 금·토 08:00~다음 날 03:00',
  },
};

/** 未收錄寫法的轉換規則用字詞 */
const HOURS_RULE = {
  ja: {
    day: { 一: '月', 二: '火', 三: '水', 四: '木', 五: '金', 六: '土', 日: '日' } as Record<string, string>,
    allDay: '24時間利用可',
    holidaysClosed: '（土日・祝日は利用不可）',
    closed: '利用不可',
    dash: '〜',
    comma: '、',
  },
  ko: {
    day: { 一: '월', 二: '화', 三: '수', 四: '목', 五: '금', 六: '토', 日: '일' } as Record<string, string>,
    allDay: '24시간 이용 가능',
    holidaysClosed: ' (주말·공휴일 이용 불가)',
    closed: '이용 불가',
    dash: '~',
    comma: ', ',
  },
};

export function hoursText(hours: string | null | undefined, lang: Lang): string {
  const h = hours?.trim() ?? '';
  if (lang === 'zh' || !h) return h;
  if (HOURS[lang][h]) return HOURS[lang][h];
  // 未收錄的寫法：轉換常見字詞，時間數字保留
  const r = HOURS_RULE[lang];
  return h
    .replace(/24小時開放/g, r.allDay)
    .replace(
      /[週周]([一二三四五六日])\s*(?:至|-|~|～)\s*[週周]([一二三四五六日])/g,
      (_, a, b) => `${r.day[a]}${r.dash}${r.day[b]} `,
    )
    .replace(/[週周]([一二三四五六日])/g, (_, a) => r.day[a])
    .replace(/例假日及國定假日不開放/g, r.holidaysClosed)
    .replace(/不開放/g, r.closed)
    .replace(/(\d)\s*[-~～]\s*(\d)/g, `$1${r.dash}$2`)
    .replace(/，/g, r.comma);
}

const SPOT: Record<Exclude<Lang, 'zh'>, Record<string, string>> = { ja: SPOT_JA, ko: SPOT_KO };

/** 位置說明的翻譯；沒有翻譯（資料更新後新增或改寫的說明）時回傳 null，畫面改顯示原文 */
export function spotText(spot: string | null | undefined, lang: Lang): string | null {
  const s = spot?.trim() ?? '';
  if (!s) return null;
  if (lang === 'zh') return s;
  return SPOT[lang][s] ?? null;
}
