/** 粗略辨識使用者的瀏覽環境，用來給出對應的「開啟位置權限」步驟。 */
export type BrowserEnv =
  | 'ios-safari'
  | 'ios-chrome'
  | 'ios-other'
  | 'in-app' // LINE / Facebook / Instagram 等 App 內建瀏覽器
  | 'android'
  | 'desktop';

export function detectBrowserEnv(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): BrowserEnv {
  if (/Line\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Threads/i.test(ua)) return 'in-app';
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    // iPadOS 13+ 會偽裝成 Mac；以觸控點數判斷
    (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  if (isIOS) {
    if (/CriOS/i.test(ua)) return 'ios-chrome';
    if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) return 'ios-other';
    return 'ios-safari';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/** 依環境回傳開啟位置權限的步驟 */
export function locationSteps(env: BrowserEnv): { title: string; steps: string[] } {
  switch (env) {
    case 'ios-safari':
      return {
        title: 'iPhone / iPad（Safari）',
        steps: [
          '點網址列左側的「大小」(aA) 圖示 →「網站設定」→「位置」改為「允許」。',
          '若仍無法定位：打開「設定」→「隱私權與安全性」→「定位服務」，確認已開啟，並把「Safari 網站」設為「使用 App 期間」，且開啟「準確位置」。',
          '回到本頁，按下方「再試一次」。',
        ],
      };
    case 'ios-chrome':
    case 'ios-other':
      return {
        title: 'iPhone / iPad（Chrome 等瀏覽器）',
        steps: [
          '打開「設定」→「隱私權與安全性」→「定位服務」，確認已開啟。',
          '在同一頁找到你使用的瀏覽器（例如 Chrome），設為「使用 App 期間」，並開啟「準確位置」。',
          '回到本頁重新整理，出現詢問時選「允許」。',
        ],
      };
    case 'in-app':
      return {
        title: 'LINE / Facebook / Instagram 內建瀏覽器',
        steps: [
          'App 內建瀏覽器常會封鎖定位。',
          '請點右上角「⋯」或分享圖示，選「用 Safari 開啟」或「以瀏覽器開啟」。',
          '在 Safari / Chrome 開啟後，出現詢問時選「允許」。',
        ],
      };
    case 'android':
      return {
        title: 'Android（Chrome）',
        steps: [
          '確認手機的「定位」已開啟（下拉通知列的快速設定）。',
          '點網址列左側的設定圖示 →「權限」→「位置」改為「允許」。',
          '回到本頁，按下方「再試一次」。',
        ],
      };
    default:
      return {
        title: '電腦瀏覽器',
        steps: [
          '點網址列左側的鎖頭／設定圖示，將「位置」改為「允許」。',
          '回到本頁，按下方「再試一次」。',
        ],
      };
  }
}
