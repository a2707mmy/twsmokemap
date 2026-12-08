// 各頁的標題與描述：建置時產生靜態頁（scripts/prerender.ts）與前端切換頁面時共用，確保一致。
//
// 用詞說明：
// - 中文：Search Console 顯示使用者多半搜尋「吸煙區」「附近吸煙區」，
//   網站內文用正式的「吸菸區」，標題／描述同時涵蓋兩種寫法。
// - 日文：日本使用者搜尋「喫煙所マップ」「喫煙所 地図」「台北 喫煙所」。
// - 韓文：韓國使用者多用「흡연구역」（也有「흡연실」「흡연장」），地名用「타이베이」「대만」。

import { districtName, hoursText, spotText } from '../i18n/areaText';
import type { Lang } from '../i18n/lang';
import { formatWalk } from './geo';
import { fromExitText, stationLabel, type MrtStation, type NearbyArea } from './stations';
import type { SmokingArea } from './types';

export const SITE_URL = 'https://twsmokemap.vercel.app';

export const SITE_NAME: Record<Lang, string> = {
  zh: '台灣吸菸區地圖',
  ja: '台湾喫煙所マップ',
  ko: '대만 흡연구역 지도',
};

/** 目前資料僅涵蓋台北市（開放資料試點），用於標題與描述中的地名 */
export const CITY = '台北';

export interface PageMeta {
  title: string;
  description: string;
}

export type PageKey = 'report' | 'rules' | 'contact' | 'stations';

export const HOME_META: Record<Lang, PageMeta> = {
  zh: {
    title: `${SITE_NAME.zh}｜找附近吸菸區・吸煙區（${CITY}）`,
    description: `找附近的吸菸區（吸煙區）：${CITY}市 260 多處政府指定吸菸區地圖，顯示開放時間、步行時間，一鍵 Google Maps 導航。也能回報煙味、查詢菸害防制規則。`,
  },
  ja: {
    title: `${SITE_NAME.ja}｜台北で近くの喫煙所を探す`,
    description:
      '台北市内 260 か所以上の公式喫煙所を地図で検索。現在地から近い喫煙所、利用時間、Google マップでの徒歩ルートを確認できます。台湾の喫煙ルールと罰金（禁煙場所での喫煙は最大 1 万台湾ドル）も日本語で解説。',
  },
  ko: {
    title: `${SITE_NAME.ko} | 타이베이 근처 흡연구역 찾기`,
    description:
      '타이베이시 공식 흡연구역 260여 곳을 지도에서 검색하세요. 현재 위치에서 가까운 흡연구역, 이용 시간, Google 지도 도보 길찾기를 확인할 수 있습니다. 대만의 흡연 규칙과 벌금(금연구역 흡연 시 최대 1만 대만달러)도 한국어로 안내합니다.',
  },
};

export const PAGE_META: Record<Lang, Record<PageKey, PageMeta>> = {
  zh: {
    report: {
      title: `回報煙味｜標記常聞到二手菸的地點｜${SITE_NAME.zh}`,
      description:
        '常在某處聞到二手菸？在地圖上標記聞到煙味的地點與時段，形成煙味熱區，幫助大家避開二手菸，一起推動無菸城市。',
    },
    rules: {
      title: `吸菸規則｜哪裡禁菸？罰多少？菸害防制法重點｜${SITE_NAME.zh}`,
      description:
        '依《菸害防制法》整理：哪些地方禁菸、室外吸菸區規定、未滿 20 歲與電子煙限制、在禁菸場所吸菸罰 2,000–10,000 元等重點與常見問答。',
    },
    contact: {
      title: `聯繫開發者｜${SITE_NAME.zh}`,
      description: '對台灣吸菸區地圖有建議、發現資料錯誤或想合作？歡迎留言給開發者。',
    },
    stations: {
      title: `捷運站附近的吸菸區｜依車站查詢｜${SITE_NAME.zh}`,
      description:
        '依台北捷運站查詢附近的吸菸區（吸煙區）：台北車站、西門、市政府、中山等車站，顯示最近的吸菸區與從哪個出口步行最近。',
    },
  },
  ja: {
    report: {
      title: `たばこの煙を報告｜${SITE_NAME.ja}`,
      description:
        '台北で受動喫煙が気になった場所を地図に記録。報告は煙の多いエリアとして表示され、みんなで煙を避けるのに役立ちます。',
    },
    rules: {
      title: `台湾の喫煙ルール｜禁煙場所・罰金・電子タバコ｜${SITE_NAME.ja}`,
      description:
        '台湾の「菸害防制法」の要点を日本語で：屋内・屋外の禁煙場所、喫煙所のルール、20 歳未満の喫煙禁止、電子タバコの全面禁止、禁煙場所での喫煙は 2,000〜10,000 台湾ドルの罰金など。',
    },
    contact: {
      title: `お問い合わせ｜${SITE_NAME.ja}`,
      description: '台湾喫煙所マップへのご提案、データの誤りのご指摘などはこちらから。',
    },
    stations: {
      title: `駅から喫煙所を探す｜台北MRT各駅周辺の喫煙所｜${SITE_NAME.ja}`,
      description:
        '台北MRTの駅ごとに周辺の喫煙所を検索。台北車站・西門・市政府・中山など、一番近い喫煙所とどの出口から近いかを日本語で案内します。',
    },
  },
  ko: {
    report: {
      title: `담배 연기 제보 | ${SITE_NAME.ko}`,
      description:
        '타이베이에서 간접흡연이 신경 쓰였던 곳을 지도에 기록하세요. 제보는 연기가 많은 구역으로 표시되어 모두가 담배 연기를 피하는 데 도움이 됩니다.',
    },
    rules: {
      title: `대만 흡연 규칙 | 금연구역·벌금·전자담배 | ${SITE_NAME.ko}`,
      description:
        '대만 「담배 위해 방지법(菸害防制法)」 핵심 정리: 실내·실외 금연구역, 흡연구역 규정, 20세 미만 흡연 금지, 전자담배 전면 금지, 금연구역 흡연 시 2,000~10,000 대만달러 벌금 등.',
    },
    contact: {
      title: `문의하기 | ${SITE_NAME.ko}`,
      description: '대만 흡연구역 지도에 대한 제안이나 데이터 오류 제보는 여기로 보내 주세요.',
    },
    stations: {
      title: `MRT역 주변 흡연구역 | 타이베이 MRT 역별 검색 | ${SITE_NAME.ko}`,
      description:
        '타이베이 MRT 역별로 주변 흡연구역을 찾아보세요. 台北車站·西門·市政府·中山 등 가장 가까운 흡연구역과 몇 번 출구에서 가까운지 한국어로 안내합니다.',
    },
  },
};

/** 捷運站頁的標題與描述（nearby：依距離排序的附近吸菸區，至少一筆） */
export function stationMeta(
  station: MrtStation,
  nearby: NearbyArea<Pick<SmokingArea, 'name'>>[],
  lang: Lang,
): PageMeta {
  const label = stationLabel(station.name);
  const first = nearby[0];
  if (!first) throw new Error(`stationMeta：${station.name} 附近沒有吸菸區，不應產生車站頁`);
  const walk = formatWalk(first.distance, lang);
  const from = fromExitText(first.exit, walk, lang);
  const others = nearby.slice(1, 3).map((n) => n.area.name.trim());

  if (lang === 'ko') {
    return {
      title: `${label} 흡연구역 | 주변 ${nearby.length}곳·가장 가까운 곳 ${walk} | ${SITE_NAME.ko}`,
      description:
        `${label} 주변 흡연구역 ${nearby.length}곳. 가장 가까운 곳은 「${first.area.name.trim()}」(${from})입니다. ` +
        '지도와 Google 지도 도보 길찾기로 안내합니다.',
    };
  }
  if (lang === 'ja') {
    // 畫面上的站名一律用中文原名，只有搜尋用的標題改成日本人搜尋的寫法（台北車站 → 台北駅）
    const searchLabel = station.name.replace(/車站$/, '駅').replace(/站$/, '駅');
    return {
      title: `${searchLabel} 喫煙所｜周辺 ${nearby.length} か所・最寄り${walk}｜${SITE_NAME.ja}`,
      description:
        `${label}周辺の喫煙所 ${nearby.length} か所。一番近いのは「${first.area.name.trim()}」（${from}）。` +
        '地図と Google マップの徒歩ルートで案内します。',
    };
  }
  return {
    // 「中山站吸菸區・吸煙區」：站名與吸菸區相連，對應大家實際搜尋的「中山站吸煙區」「中山站吸菸區」
    title: `${label}吸菸區・吸煙區｜附近 ${nearby.length} 處・最近${walk}｜${SITE_NAME.zh}`,
    description:
      `${label}附近的吸菸區（吸煙區）共 ${nearby.length} 處：最近的是「${first.area.name.trim()}」，${from}。` +
      (others.length ? `另有${others.map((o) => `「${o}」`).join('、')}等，` : '') +
      '提供地圖與 Google Maps 步行導航。',
  };
}

type AreaLike = Pick<SmokingArea, 'name' | 'address' | 'district' | 'note' | 'source'>;

/** 顯示用名稱：名稱本身已含「吸菸區／吸煙區」就不重複加 */
export function areaLabel(name: string, lang: Lang = 'zh'): string {
  const n = name.trim();
  if (/吸[菸煙]區$/.test(n)) return n;
  if (lang === 'ko') return `${n} 흡연구역`;
  return lang === 'ja' ? `${n} 喫煙所` : `${n} 吸菸區`;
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
export function areaMeta(area: AreaLike, lang: Lang = 'zh'): PageMeta {
  const label = areaLabel(area.name, lang);
  const district = districtName(area.district, lang);
  const address = area.address?.trim() ?? '';
  const { hours, spot, other } = splitNote(area);

  if (lang === 'ko') {
    const parts = [`타이베이시 ${district}의 흡연구역 「${area.name.trim()}」(${address}).`];
    if (hours) parts.push(` 이용 시간: ${hoursText(hours, 'ko')}.`);
    const spotKo = spotText(spot, 'ko');
    if (spotKo) parts.push(` 위치: ${spotKo}.`);
    parts.push(' 지도에서 위치를 확인하고 Google 지도 도보 길찾기로 이동할 수 있습니다.');
    return {
      title: `${label} | 타이베이 ${district} | ${SITE_NAME.ko}`,
      description: parts.join(''),
    };
  }

  if (lang === 'ja') {
    const parts = [`台北市${district}の喫煙所「${area.name.trim()}」（${address}）。`];
    if (hours) parts.push(`利用時間：${hoursText(hours, 'ja')}。`);
    const spotJa = spotText(spot, 'ja');
    if (spotJa) parts.push(`場所：${spotJa}。`);
    parts.push('地図で場所を確認し、Google マップで徒歩ルートを案内できます。');
    return {
      title: `${label}｜${CITY}・${district}｜${SITE_NAME.ja}`,
      description: parts.join(''),
    };
  }

  const place = `${CITY}${district}`;
  const parts = [`${label}位於${place}${address}（吸煙區）。`];
  if (hours) parts.push(`開放時間：${hours}。`);
  if (spot) parts.push(`位置：${spot}。`);
  if (other) parts.push(`${other}。`);
  parts.push('提供地圖位置、步行時間與 Google Maps 導航。');

  return {
    title: `${label}｜${place}｜${SITE_NAME.zh}`,
    description: parts.join('').replace(/。。/g, '。'),
  };
}
