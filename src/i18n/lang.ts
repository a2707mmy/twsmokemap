// 支援的語言。中文為預設（網址無前綴），日文版網址以 /ja、韓文版以 /ko 開頭。
// 切換語言是一般的頁面跳轉（整頁重新載入），所以一個頁面的生命週期內語言不會改變；
// Google 地圖的介面語言也只能在載入時決定，正好一致。

export type Lang = 'zh' | 'ja' | 'ko';

export const LANGS: Lang[] = ['zh', 'ja', 'ko'];

export const LANG_PREFIX: Record<Lang, string> = { zh: '', ja: '/ja', ko: '/ko' };

/** <html lang> 與 hreflang 用的語言代碼 */
export const HTML_LANG: Record<Lang, string> = { zh: 'zh-Hant', ja: 'ja', ko: 'ko' };

export const OG_LOCALE: Record<Lang, string> = { zh: 'zh_TW', ja: 'ja_JP', ko: 'ko_KR' };

/** Google Maps JavaScript API 的 language 參數（地圖上的地名語言） */
export const MAPS_LANGUAGE: Record<Lang, string> = { zh: 'zh-TW', ja: 'ja', ko: 'ko' };
