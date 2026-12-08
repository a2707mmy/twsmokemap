import { useEffect, useState } from 'react';
import MapView from '../../components/MapView';
import LocationGuide from '../../components/LocationGuide';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useLang, useT } from '../../i18n/context';
import { addSmellReport, fetchSmellReports } from '../../lib/data';
import { canReport, RATE_LIMIT_INFO, recordReport } from '../../lib/rateLimit';
import {
  type LatLng,
  type ReportType,
  type SmellReport,
  type TimeSlot,
} from '../../lib/types';

export default function ReportView() {
  const lang = useLang();
  const t = useT();
  const { center, userLocation, accuracy, status, locateTick, locate, autoLocate } = useGeolocation(lang);
  const [guideOpen, setGuideOpen] = useState(false);
  const [point, setPoint] = useState<LatLng | null>(null);
  const [reports, setReports] = useState<SmellReport[]>([]);
  const [reportType, setReportType] = useState<ReportType>(2);
  const [timeSlot, setTimeSlot] = useState<TimeSlot>('noon');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    autoLocate();
  }, [autoLocate]);

  // 被拒絕時（或使用者按「用我目前的位置」失敗）顯示開啟權限步驟；
  // 回報頁不強制詢問，未授權時只在使用者按鈕後才請求
  useEffect(() => {
    if (status === 'denied') setGuideOpen(true);
    if (status === 'granted') setGuideOpen(false);
  }, [status]);

  useEffect(() => {
    fetchSmellReports().then(setReports).catch(() => setReports([]));
  }, []);

  // 預設把選取點設為地圖中心，使用者可再點地圖調整
  useEffect(() => {
    setPoint((p) => p ?? center);
  }, [center]);

  // 按「用我目前的位置」成功定位後，把回報點移到使用者所在位置
  useEffect(() => {
    if (locateTick > 0) setPoint(center);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locateTick]);

  // 送出完成的提示視窗：按 Esc 也能關閉
  useEffect(() => {
    if (!done) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDone(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [done]);

  async function submit() {
    if (!point) {
      setError(t.report.needPoint);
      return;
    }
    if (!canReport()) {
      setError(t.report.tooMany(RATE_LIMIT_INFO.max));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await addSmellReport({
        lat: point.lat,
        lng: point.lng,
        report_type: reportType,
        time_slot: timeSlot,
        note: note.trim() || undefined,
      });
      recordReport();
      const updated = await fetchSmellReports();
      setReports(updated);
      setDone(true);
      setNote('');
    } catch {
      setError(t.report.failed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-full flex-col sm:flex-row">
      {/* 地圖（選位置 + 熱區） */}
      <div className="relative order-1 min-h-[38vh] flex-1">
        <MapView
          center={center}
          areas={[]}
          smellReports={reports}
          pickedPoint={point}
          onPick={(p) => setPoint(p)}
          recenterKey={locateTick}
          userLocation={userLocation}
          userAccuracy={accuracy}
        />
        {guideOpen && (
          <LocationGuide status={status} onLocate={locate} onDismiss={() => setGuideOpen(false)} />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/40 to-transparent p-3 text-center text-xs text-white">
          {t.report.mapHint}
        </div>
      </div>

      {/* 表單 */}
      <aside className="order-2 flex flex-col gap-4 overflow-y-auto border-t border-slate-200 p-4 sm:w-96 sm:border-l sm:border-t-0">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.report.title}</h2>
          <p className="text-xs text-slate-500">{t.report.intro}</p>
        </div>

        <button
          onClick={locate}
          className="self-start rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          {t.report.useMyLocation}
        </button>

        {/* 回報狀況（三選一） */}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">{t.report.situation}</legend>
          <div className="flex flex-col gap-2">
            {(Object.entries(t.report.types) as [string, string][]).map(([val, label]) => (
              <label
                key={val}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                  reportType === Number(val)
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="reportType"
                  value={val}
                  checked={reportType === Number(val)}
                  onChange={() => setReportType(Number(val) as ReportType)}
                  className="accent-brand-600"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {/* 時段 */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">{t.report.timeSlot}</label>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(t.report.slots) as [TimeSlot, string][]).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setTimeSlot(val)}
                className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                  timeSlot === val
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 備註 */}
        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-slate-700">
            {t.report.note}
          </label>
          <textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={200}
            placeholder={t.report.notePlaceholder}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          onClick={submit}
          disabled={submitting}
          className="rounded-xl bg-smell px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
        >
          {submitting ? t.report.submitting : t.report.submit}
        </button>

        <p className="text-[11px] leading-relaxed text-slate-400">
          {t.report.footnote(RATE_LIMIT_INFO.max)}
        </p>
      </aside>

      {/* 送出完成：跳出提示（留在原頁，關掉後可在熱區看到剛送出的回報） */}
      {done && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-6"
          onClick={() => setDone(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-done-title"
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-4xl" aria-hidden>
              🙏
            </span>
            <h2 id="report-done-title" className="mt-2 text-lg font-bold text-slate-800">
              {t.report.thanksTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-500">{t.report.thanksBody}</p>
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
              {t.report.forwardNotice}
            </p>
            <button
              autoFocus
              onClick={() => setDone(false)}
              className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              {t.report.gotIt}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
