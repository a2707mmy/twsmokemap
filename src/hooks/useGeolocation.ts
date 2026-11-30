import { useCallback, useState, useSyncExternalStore } from 'react';
import { DICT } from '../i18n/dict';
import type { Lang } from '../i18n/lang';
import { TAIPEI_CENTER } from '../lib/config';
import type { LatLng } from '../lib/types';

export type GeoStatus = 'idle' | 'prompt' | 'locating' | 'granted' | 'denied' | 'unavailable';

type GeoError = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

// ── 全站共用的「我的位置」 ──────────────────────────────────
// 定位結果放在模組層級、所有頁面共用：切換分頁時沿用同一個位置，不重新向裝置要位置。
// 否則每頁各自定位，室內時 GPS / 基地台 / 快取位置的結果可能差上百公尺，
// 「找吸菸區」與「回報煙味」的藍點就會落在不同地方。
interface SharedGeo {
  /** 真正定位成功取得的使用者位置；未定位 / 失敗時為 null（不畫藍點，避免把台北市中心誤當成使用者位置） */
  userLocation: LatLng | null;
  /** 定位誤差半徑（公尺，裝置回報的 coords.accuracy）；未定位時為 null */
  accuracy: number | null;
  status: GeoStatus;
  error: GeoError | null;
  /** 每次定位成功遞增；地圖以此為訊號「平移到使用者位置」（座標相同也會回到所在處） */
  tick: number;
}

const INITIAL: SharedGeo = { userLocation: null, accuracy: null, status: 'idle', error: null, tick: 0 };
let shared: SharedGeo = INITIAL;
/** 自動定位正在查詢權限中（查詢是非同步的，期間 status 尚未變成 locating） */
let autoLocating = false;
const listeners = new Set<() => void>();

function setShared(patch: Partial<SharedGeo>) {
  shared = { ...shared, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getSnapshot = () => shared;

/** 僅供測試：重設共用的定位狀態 */
export function __resetGeolocation() {
  shared = INITIAL;
  listeners.forEach((l) => l());
}

/**
 * 取得使用者定位。拒絕或失敗時 fallback 到台北市中心，並提供清楚的錯誤訊息。
 * 位置與狀態全站共用；地圖中心（center）則是各頁自己的（例如吸菸區頁會移到該地點）。
 */
export function useGeolocation(lang: Lang = 'zh') {
  const msg = DICT[lang].geo;
  const geo = useSyncExternalStore(subscribe, getSnapshot);
  // 已經定位過：新頁面的地圖直接從使用者位置開始
  const [center, setCenter] = useState<LatLng>(() => shared.userLocation ?? TAIPEI_CENTER);

  // 定位成功（tick 改變）→ 地圖中心移到使用者位置。
  // 必須在「同一次 render」就更新 center（React「依變化調整 state」的寫法），不能用 useEffect：
  // 用 effect 會晚一次 render，期間 locateTick 已變但 center 還是舊值，
  // 回報頁會把回報點放在舊中心、地圖也會平移到舊中心。
  const [seenTick, setSeenTick] = useState(shared.tick);
  if (geo.tick !== seenTick) {
    setSeenTick(geo.tick);
    if (geo.userLocation) setCenter(geo.userLocation);
  }

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setShared({ status: 'unavailable', error: 'unsupported', userLocation: null, accuracy: null });
      setCenter(TAIPEI_CENTER);
      return;
    }
    setShared({ status: 'locating', error: null });

    const onSuccess = (pos: GeolocationPosition) => {
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const acc = pos.coords.accuracy;
      setShared({
        userLocation: here,
        accuracy: Number.isFinite(acc) && acc > 0 ? acc : null,
        status: 'granted',
        error: null,
        tick: shared.tick + 1,
      });
    };

    const onError = (err: GeolocationPositionError) => {
      // 高精度失敗時，再用低精度試一次（室內 / 無 GPS 時較容易成功）
      if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 120000,
        });
        return;
      }
      onFinalError(err);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setCenter(TAIPEI_CENTER);
      if (err.code === err.PERMISSION_DENIED) {
        setShared({ status: 'denied', error: 'denied', userLocation: null, accuracy: null });
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setShared({ status: 'unavailable', error: 'unavailable', userLocation: null, accuracy: null });
      } else {
        setShared({ status: 'unavailable', error: 'timeout', userLocation: null, accuracy: null });
      }
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }, []);

  /**
   * 進頁面時呼叫：已經定位過（或正在定位）就沿用，不重新要位置；
   * 已授權就直接定位；尚未詢問過則不直接跳出系統詢問，
   * 改顯示說明卡讓使用者按「開啟定位」（由使用者手勢觸發，iOS 上較不易被忽略或誤按拒絕）；
   * 已被拒絕則直接顯示開啟步驟。
   */
  const autoLocate = useCallback(async () => {
    // 已定位、正在定位、或另一次自動定位還在查權限（例如 React 開發模式會執行兩次）：不重複要位置
    if (shared.userLocation || shared.status === 'locating' || autoLocating) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      locate();
      return;
    }
    autoLocating = true;
    try {
      const perm = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
      if (perm?.state === 'granted') {
        locate();
      } else if (perm?.state === 'denied') {
        setShared({ status: 'denied', error: 'denied' });
      } else {
        setShared({ status: 'prompt', error: null });
      }
    } catch {
      // 不支援 Permissions API（舊版 iOS 等）：顯示說明卡，由使用者按下後再詢問
      setShared({ status: 'prompt', error: null });
    } finally {
      autoLocating = false;
    }
  }, [locate]);

  return {
    center,
    userLocation: geo.userLocation,
    accuracy: geo.accuracy,
    status: geo.status,
    message: geo.error ? msg[geo.error] : null,
    locateTick: geo.tick,
    locate,
    autoLocate,
    setCenter,
  };
}
