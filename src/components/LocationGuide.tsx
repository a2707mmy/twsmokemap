import { useMemo } from 'react';
import { useLang, useT } from '../i18n/context';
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
  const lang = useLang();
  const t = useT();
  const guide = useMemo(() => locationSteps(env, lang), [env, lang]);

  if (status !== 'prompt' && status !== 'denied') return null;

  return (
    <div
      role="dialog"
      aria-label={t.guide.aria}
      className="absolute inset-x-3 top-16 z-40 mx-auto max-w-sm rounded-2xl bg-white p-4 text-sm text-slate-700 shadow-2xl ring-1 ring-slate-200 sm:top-4"
    >
      {status === 'prompt' ? (
        <>
          <p className="text-base font-bold text-slate-900">{t.guide.promptTitle}</p>
          <p className="mt-1 text-xs text-slate-500">
            {t.guide.promptBody}
            {env === 'in-app' && t.guide.inAppHint}
          </p>
          <p className="mt-2 text-xs text-slate-500">{t.guide.promptHow}</p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={onLocate}
              className="flex-1 rounded-lg bg-brand-600 px-3 py-2 font-medium text-white hover:bg-brand-700"
            >
              {t.guide.enable}
            </button>
            <button
              onClick={onDismiss}
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50"
            >
              {t.guide.later}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-base font-bold text-slate-900">{t.guide.deniedTitle}</p>
          <p className="mt-1 text-xs text-slate-500">
            {t.guide.deniedBody}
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
              {t.guide.retry}
            </button>
            <button
              onClick={onDismiss}
              className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50"
            >
              {t.guide.close}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
