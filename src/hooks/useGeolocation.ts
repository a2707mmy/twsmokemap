import { useCallback, useState } from 'react';
import { DICT } from '../i18n/dict';
import type { Lang } from '../i18n/lang';
import { TAIPEI_CENTER } from '../lib/config';
import type { LatLng } from '../lib/types';

export type GeoStatus = 'idle' | 'prompt' | 'locating' | 'granted' | 'denied' | 'unavailable';

/**
 * 取得使用者定位。拒絕或失敗時 fallback 到台北市中心，並提供清楚的錯誤訊息。
 */
export function useGeolocation(lang: Lang = 'zh') {
  const msg = DICT[lang].geo;
  const [center, setCenter] = useState<LatLng>(TAIPEI_CENTER);
  // 真正定位成功取得的使用者位置；未定位 / 失敗時為 null（地圖不畫「你的位置」藍點，
  // 避免把台北市中心 fallback 誤顯示成使用者所在處）
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  // 每次成功定位都遞增；地圖以此為訊號「強制平移到使用者位置」，
  // 即使座標與上次相同（例如使用者手動拖開地圖後再按定位）也會回到所在位置。
  const [locateTick, setLocateTick] = useState(0);

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setMessage(msg.unsupported);
      setCenter(TAIPEI_CENTER);
      setUserLocation(null);
      return;
    }
    setStatus('locating');
    setMessage(null);

    const onSuccess = (pos: GeolocationPosition) => {
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCenter(here);
      setUserLocation(here);
      setStatus('granted');
      setMessage(null);
      setLocateTick((t) => t + 1);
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
      setUserLocation(null);
      if (err.code === err.PERMISSION_DENIED) {
        setStatus('denied');
        setMessage(msg.denied);
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setStatus('unavailable');
        setMessage(msg.unavailable);
      } else {
        setStatus('unavailable');
        setMessage(msg.timeout);
      }
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }, [msg]);

  /**
   * 進頁面時呼叫：已授權就直接定位；尚未詢問過則不直接跳出系統詢問，
   * 改顯示說明卡讓使用者按「開啟定位」（由使用者手勢觸發，iOS 上較不易被忽略或誤按拒絕）；
   * 已被拒絕則直接顯示開啟步驟。
   */
  const autoLocate = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      locate();
      return;
    }
    try {
      const perm = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
      if (perm?.state === 'granted') {
        locate();
      } else if (perm?.state === 'denied') {
        setStatus('denied');
        setMessage(msg.denied);
      } else {
        setStatus('prompt');
      }
    } catch {
      // 不支援 Permissions API（舊版 iOS 等）：顯示說明卡，由使用者按下後再詢問
      setStatus('prompt');
    }
  }, [locate, msg]);

  return { center, userLocation, status, message, locateTick, locate, autoLocate, setCenter };
}
