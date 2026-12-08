import { useEffect, useState, type MouseEvent } from 'react';
import { hoursText, spotText } from '../../i18n/areaText';
import { useLang, useT } from '../../i18n/context';
import { hasVoted, rememberVote, upvoteArea } from '../../lib/data';
import { formatWalk } from '../../lib/geo';
import { splitNote } from '../../lib/seo';
import { stationPath } from '../../lib/routes';
import { fromExitText, stationLabel, stationsNearArea, type MrtStation, type NearbyStation } from '../../lib/stations';
import type { SmokingArea } from '../../lib/types';
import { SourceBadge } from '../../components/Badge';

interface Props {
  area: SmokingArea;
  onClose: () => void;
  /** 站內切換頁面（不重新載入）；沒給就用一般連結 */
  onNavigate?: (path: string) => void;
}

// 捷運站資料（約 54KB）用到才載入，載入一次後共用
let stationsPromise: Promise<MrtStation[]> | null = null;
const loadStations = () =>
  (stationsPromise ??= import('../../data/mrtStations.json').then((m) => m.default as MrtStation[]));

const isPlainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

/** 底部彈出的吸菸區詳情卡。 */
export default function AreaDetail({ area, onClose, onNavigate }: Props) {
  const lang = useLang();
  const t = useT();
  // 附近捷運站：連到車站頁（使用者可看同一站附近的其他吸菸區；搜尋引擎也能循連結找到車站頁）
  const [nearStations, setNearStations] = useState<NearbyStation[]>([]);
  useEffect(() => {
    let active = true;
    loadStations().then((s) => active && setNearStations(stationsNearArea(area, s)));
    return () => {
      active = false;
    };
  }, [area.lat, area.lng]);
  // 「👍 位置正確」：真的存進資料庫；這台裝置投過的地點記在 localStorage，避免重複按
  const [votes, setVotes] = useState(area.upvotes);
  const [voted, setVoted] = useState(() => hasVoted(area.name));
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState(false);

  async function vote() {
    if (voted || voting) return;
    setVoting(true);
    setVoteError(false);
    try {
      const n = await upvoteArea(area.id);
      if (n === null) throw new Error('not found');
      setVotes(n);
      setVoted(true);
      rememberVote(area.name);
    } catch {
      setVoteError(true);
    } finally {
      setVoting(false);
    }
  }
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${area.lat},${area.lng}&travelmode=walking`;
  // 日文、韓文版：官方資料的開放時間與位置說明顯示譯文並附原文；中文版照原樣顯示備註
  const note = lang !== 'zh' ? splitNote(area) : null;
  const spotTranslated = note ? spotText(note.spot, lang) : null;

  return (
    <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl border-t border-slate-200 bg-white p-4 shadow-2xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-80 sm:rounded-2xl sm:border">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900">{area.name}</h3>
        <button
          onClick={onClose}
          aria-label={t.detail.close}
          className="-mr-1 -mt-1 rounded-full p-1 text-slate-400 hover:bg-slate-100"
        >
          ✕
        </button>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <SourceBadge source={area.source} />
        {typeof area.distance_m === 'number' && (
          <span className="text-xs font-medium text-brand-600">
            {formatWalk(area.distance_m, lang)}
          </span>
        )}
      </div>

      {area.address && <p className="mt-2 text-sm text-slate-600">📍 {area.address}</p>}
      {note ? (
        <>
          {note.hours && (
            <p className="mt-1 text-sm text-slate-600">
              {t.detail.hours}{t.detail.colon}{hoursText(note.hours, lang)}
            </p>
          )}
          {note.spot &&
            (spotTranslated ? (
              <>
                <p className="mt-1 text-sm text-slate-600">
                  {t.detail.spot}{t.detail.colon}{spotTranslated}
                </p>
                {/* 原文：方便對照現場告示，或拿給當地人看 */}
                <p className="text-xs text-slate-400">
                  {t.detail.spotOriginal}{t.detail.colon}<span lang="zh-Hant">{note.spot}</span>
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-500">
                {t.detail.spotUntranslated}{t.detail.colon}<span lang="zh-Hant">{note.spot}</span>
              </p>
            ))}
          {note.other && (
            <p className="mt-1 text-sm text-slate-500" lang="zh-Hant">
              {note.other}
            </p>
          )}
        </>
      ) : (
        area.note && <p className="mt-1 text-sm text-slate-500">{area.note}</p>
      )}

      {nearStations.length > 0 && (
        <p className="mt-1 text-sm text-slate-600">
          🚇 {t.detail.nearStation}
          {t.detail.colon}
          {nearStations.map((n, i) => {
            const path = stationPath(n.station.slug, lang);
            const walk = fromExitText(n.exit, formatWalk(n.distance, lang), lang);
            return (
              <span key={n.station.slug}>
                {i > 0 && (lang === 'ko' ? ', ' : '、')}
                <a
                  href={path}
                  onClick={(e) => {
                    if (!onNavigate || !isPlainClick(e)) return;
                    e.preventDefault();
                    onNavigate(path);
                  }}
                  className="font-medium text-brand-700 underline underline-offset-2"
                >
                  {stationLabel(n.station.name)}
                </a>
                <span className="text-slate-500">{lang === 'ko' ? ` (${walk})` : `（${walk}）`}</span>
              </span>
            );
          })}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <a
          href={navUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 rounded-xl bg-brand-600 px-3 py-2 text-center text-sm font-medium text-white transition hover:bg-brand-700"
        >
          {t.detail.navigate}
        </a>
        <button
          onClick={vote}
          disabled={voted || voting}
          aria-pressed={voted}
          className={`rounded-xl border px-3 py-2 text-sm font-medium transition disabled:cursor-default ${
            voted
              ? 'border-brand-200 bg-brand-50 text-brand-700'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50'
          }`}
          title={t.detail.voteTitle}
        >
          {voted ? `✓ ${t.detail.voted} · ${votes}` : `👍 ${t.detail.voteLabel} · ${votes}`}
        </button>
      </div>
      {voteError && <p className="mt-2 text-xs text-red-600">{t.detail.voteFailed}</p>}
    </div>
  );
}
