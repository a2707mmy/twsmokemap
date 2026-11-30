import { useMemo } from 'react';
import { detectBrowserEnv, locationSteps } from '../lib/platform';
import type { GeoStatus } from '../hooks/useGeolocation';

interface Props {
  status: GeoStatus;
  onLocate: () => void;
  onDismiss: () => void;
}

/**
 * 定位引導卡：
 * - prompt：說明為何需要位置，按鈕觸發瀏覽器詢問
 * - denied：依裝置（iOS Safari / iOS Chrome / App 內瀏覽器 / Android）列出開啟權限步驟
 */
export default function LocationGuide({ status, onLocate, onDismiss }: Props) {
  const env = useMemo(() => detectBrowserEnv(), []);
  const guide = useMemo(() => locationSteps(env), [env]);

  if (status !== 'prompt' && status !== 'denied') return null;

  return (
    <div
      role="dialog"
      aria-label="位置權限說明"
      className="absolute inset-x-3 top-16 z-40 mx-auto max-w-sm rounded-2xl bg-white p-4 text-sm text-slate-700 shadow-2xl ring-1 ring-slate-200 sm:top-4"
    >
      {status === 'prompt' ? (
        <>
          <p className="text-base font-bold text-slate-900">📍 開啟定位，找離你最近的吸菸區</p>
          <p className="mt-1 text-xs text-slate-500">
            位置只用來在地圖上顯示你所在處與計算步行時間，不會上傳或儲存。
            {env === 'in-app' && ' 目前在 App 內建瀏覽器中，若無法定位請改用 Safari / Chrome 開啟。'}
          </p>
          <p className="mt-2 text-xs text-slate-500">按下後，瀏覽器會詢問是否允許，請選「允許」。</p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={onLocate}
              className="flex-1 rounded-lg bg-brand-600 px-3 py-2 font-medium text-white hover:bg-brand-700"
            >
              開啟定位
            </button>
            <button
              onClick={onDismiss}
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50"
            >
              稍後
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-base font-bold text-slate-900">無法取得你的位置</p>
          <p className="mt-1 text-xs text-slate-500">
            位置權限未開啟，目前以台北市中心顯示。依下列步驟開啟後即可定位：
          </p>
          <p className="mt-3 text-xs font-semibold text-slate-800">{guide.title}</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs leading-relaxed">
            {guide.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="mt-3 flex gap-2">
            <button
              onClick={onLocate}
              className="flex-1 rounded-lg bg-brand-600 px-3 py-2 font-medium text-white hover:bg-brand-700"
            >
              再試一次
            </button>
            <button
              onClick={onDismiss}
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50"
            >
              關閉
            </button>
          </div>
        </>
      )}
    </div>
  );
}
