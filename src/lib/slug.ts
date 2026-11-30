/**
 * 吸菸區的網址代碼（/area/<代碼>）。
 *
 * 以名稱做 FNV-1a 32-bit 雜湊後轉 base36：純 ASCII、長度短、同名永遠得到同一個代碼，
 * 且不依賴資料庫 uuid（重新匯入資料時 uuid 會變，網址不能跟著變）。
 * 建置時（scripts/prerender.ts）與前端共用本函式，兩邊算出的網址必定一致。
 */
export function areaSlug(name: string): string {
  const bytes = new TextEncoder().encode(name.trim());
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
