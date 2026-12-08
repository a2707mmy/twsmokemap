import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { APIProvider, AdvancedMarker, Map, Pin, useMap } from '@vis.gl/react-google-maps';
import { useLang, useT } from '../i18n/context';
import { MAPS_LANGUAGE } from '../i18n/lang';
import { GOOGLE_MAPS_API_KEY, HAS_GOOGLE_MAPS } from '../lib/config';
import type { Bounds, LatLng, SmellReport, SmokingArea } from '../lib/types';

export interface MapViewProps {
  center: LatLng;
  areas: SmokingArea[];
  selectedId?: string | null;
  onSelectArea?: (id: string) => void;
  smellReports?: SmellReport[];
  /** 回報模式：點地圖選位置 */
  pickedPoint?: LatLng | null;
  onPick?: (p: LatLng) => void;
  /** 地圖視野（縮放/拖曳）改變時回報目前可視邊界 */
  onBoundsChange?: (b: Bounds) => void;
  /** 每次成功定位遞增；變動時地圖強制平移＋拉近到 center */
  recenterKey?: number;
  /** 真正定位到的使用者位置；null / 未提供時不顯示「你的位置」藍點 */
  userLocation?: LatLng | null;
  /** 定位誤差半徑（公尺）；有值時在藍點周圍畫出誤差範圍 */
  userAccuracy?: number | null;
  /** 地標（例如捷運站）：以標籤顯示在地圖上，不可點擊 */
  landmark?: { lat: number; lng: number; label: string } | null;
}

/** 定位誤差圈的顏色（與藍點同色系，淡淡一層，不擋住地圖與標記） */
const ACCURACY_STYLE = { color: '#3b82f6', fillOpacity: 0.12, strokeOpacity: 0.35 };

const AREA_COLORS = {
  officialBg: '#0b7575',
  crowdBg: '#d97706',
  selectedBg: '#dc2626', // 選中＝紅色，最顯眼
  glyph: '#ffffff',
};

/** 過濾掉座標無效（NaN/undefined）的項目，避免地圖標記崩潰 */
const hasValidCoords = <T extends { lat: number; lng: number }>(x: T) =>
  Number.isFinite(x.lat) && Number.isFinite(x.lng);

// Google 地圖金鑰驗證失敗（網址未授權、額度或帳單問題）時，Google 會呼叫 window.gm_authFailure。
// 曾發生：驗證失敗後地圖標記元件丟出錯誤，整個網站變成全白。改成只把地圖換成示意地圖。
let mapsAuthFailed = false;
const authFailureListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  (window as Window & { gm_authFailure?: () => void }).gm_authFailure = () => {
    mapsAuthFailed = true;
    authFailureListeners.forEach((notify) => notify());
  };
}

function useMapsAuthFailed(): boolean {
  const [failed, setFailed] = useState(mapsAuthFailed);
  useEffect(() => {
    const notify = () => setFailed(true);
    authFailureListeners.add(notify);
    if (mapsAuthFailed) notify();
    return () => {
      authFailureListeners.delete(notify);
    };
  }, []);
  return failed;
}

/** Google 地圖出錯時只換掉地圖，網站其他部分照常運作 */
class MapErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('Google 地圖發生錯誤，改用示意地圖', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** 對外的地圖元件：有金鑰用 Google Maps，否則（或 Google 地圖出錯時）用示意地圖。 */
export default function MapView(props: MapViewProps) {
  const authFailed = useMapsAuthFailed();
  if (!HAS_GOOGLE_MAPS || authFailed) return <SchematicMap {...props} />;
  return (
    <MapErrorBoundary fallback={<SchematicMap {...props} />}>
      <GoogleMapView {...props} />
    </MapErrorBoundary>
  );
}

// 每次成功定位（recenterKey 遞增）就把地圖平移＋拉近到使用者位置，
// 即使座標與上次相同（手動拖開後再按定位）也會回到所在位置。
function MapController({ center, recenterKey }: { center: LatLng; recenterKey?: number }) {
  const map = useMap();
  const centerRef = useRef(center);
  centerRef.current = center;
  const lastKey = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!map || recenterKey == null || recenterKey === 0) return;
    if (recenterKey !== lastKey.current) {
      lastKey.current = recenterKey;
      map.panTo(centerRef.current);
      map.setZoom(16);
    }
  }, [map, recenterKey]);
  return null;
}

/**
 * 定位誤差圈：像 Google 地圖一樣在藍點周圍畫出誤差範圍（半徑＝裝置回報的誤差公尺數）。
 * 用 google.maps.Circle，半徑以實際公尺計算，縮放地圖時大小會跟著正確變化。
 * 不可點擊，回報頁點地圖選位置時不會被它擋住。
 */
function AccuracyCircle({ center, radius }: { center: LatLng; radius: number }) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);
  useEffect(() => {
    if (!map) return;
    const circle = new google.maps.Circle({
      map,
      center,
      radius,
      clickable: false,
      strokeColor: ACCURACY_STYLE.color,
      strokeOpacity: ACCURACY_STYLE.strokeOpacity,
      strokeWeight: 1,
      fillColor: ACCURACY_STYLE.color,
      fillOpacity: ACCURACY_STYLE.fillOpacity,
      zIndex: 0,
    });
    circleRef.current = circle;
    return () => {
      circle.setMap(null);
      circleRef.current = null;
    };
    // 只在地圖就緒時建立一次；位置與半徑的變化由下方 effect 更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  useEffect(() => {
    circleRef.current?.setCenter(center);
    circleRef.current?.setRadius(radius);
  }, [center, radius]);
  return null;
}

// ── Google Maps ────────────────────────────────────────────
function GoogleMapView({
  center,
  areas,
  selectedId,
  onSelectArea,
  smellReports,
  pickedPoint,
  onPick,
  onBoundsChange,
  recenterKey,
  userLocation,
  userAccuracy,
  landmark,
}: MapViewProps) {
  const lang = useLang();
  const t = useT();
  const youTitle = userAccuracy ? t.map.youAccuracy(Math.round(userAccuracy)) : t.map.you;
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language={MAPS_LANGUAGE[lang]} region="TW">
      <Map
        className="h-full w-full"
        defaultCenter={center}
        defaultZoom={15}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        mapId="twsmokemap"
        onClick={(e) => {
          const ll = e.detail.latLng;
          if (ll && onPick) onPick({ lat: ll.lat, lng: ll.lng });
        }}
        onIdle={(e) => {
          if (!onBoundsChange) return;
          const b = e.map.getBounds();
          if (!b) return;
          const ne = b.getNorthEast();
          const sw = b.getSouthWest();
          onBoundsChange({ north: ne.lat(), east: ne.lng(), south: sw.lat(), west: sw.lng() });
        }}
      >
        <MapController center={center} recenterKey={recenterKey} />
        {userLocation && userAccuracy ? (
          <AccuracyCircle center={userLocation} radius={userAccuracy} />
        ) : null}
        {/* 使用者位置（僅在真正定位成功時顯示）。
            AdvancedMarker 預設以內容「底部中央」對準座標（適合水滴形圖釘），
            圓點要改成以「中心」對準，否則會往上偏半顆。
            zIndex 放在圖釘之上：回報頁的圖釘預設就在使用者位置，圖釘尖端會指著藍點而不是蓋住它。 */}
        {userLocation && (
          <AdvancedMarker
            position={userLocation}
            title={youTitle}
            anchorLeft="-50%"
            anchorTop="-50%"
            zIndex={1000}
          >
            <div
              data-testid="user-location"
              className="h-4 w-4 rounded-full border-2 border-white bg-blue-500 shadow"
            />
          </AdvancedMarker>
        )}

        {/* 煙味回報（紅點，半透明） */}
        {smellReports?.filter(hasValidCoords).map((r) => (
          <AdvancedMarker
            key={r.id}
            position={{ lat: r.lat, lng: r.lng }}
            anchorLeft="-50%"
            anchorTop="-50%"
          >
            <div className="h-3 w-3 rounded-full bg-smell/60 ring-2 ring-smell/30" />
          </AdvancedMarker>
        ))}

        {/* 吸菸區 */}
        {areas.filter(hasValidCoords).map((a) => (
          <AdvancedMarker
            key={a.id}
            position={{ lat: a.lat, lng: a.lng }}
            onClick={() => onSelectArea?.(a.id)}
          >
            <Pin
              background={
                selectedId === a.id
                  ? AREA_COLORS.selectedBg
                  : a.source === 'official'
                    ? AREA_COLORS.officialBg
                    : AREA_COLORS.crowdBg
              }
              borderColor="#ffffff"
              glyphColor={AREA_COLORS.glyph}
              scale={selectedId === a.id ? 1.6 : 1}
            />
          </AdvancedMarker>
        ))}

        {/* 地標（捷運站） */}
        {landmark && (
          <AdvancedMarker position={landmark} title={landmark.label} zIndex={900}>
            <LandmarkBadge label={landmark.label} />
          </AdvancedMarker>
        )}

        {/* 回報選取的點 */}
        {pickedPoint && (
          <AdvancedMarker position={pickedPoint}>
            <Pin background="#dc2626" borderColor="#ffffff" glyphColor="#fff" />
          </AdvancedMarker>
        )}
      </Map>
    </APIProvider>
  );
}

// ── 示意地圖（無金鑰時的 fallback） ─────────────────────────
const SPAN = 0.02; // 顯示範圍（約 ±2 公里）

function project(p: LatLng, center: LatLng) {
  // 將經緯度投影到 0–100% 的方框座標（北上、東右）
  const x = 50 + ((p.lng - center.lng) / SPAN) * 50;
  const y = 50 - ((p.lat - center.lat) / SPAN) * 50;
  return { x: Math.max(2, Math.min(98, x)), y: Math.max(2, Math.min(98, y)) };
}

function SchematicMap({
  center,
  areas,
  selectedId,
  onSelectArea,
  smellReports,
  pickedPoint,
  onPick,
  userLocation,
  userAccuracy,
  landmark,
}: MapViewProps) {
  const t = useT();
  const userXY = userLocation ? project(userLocation, center) : null;
  // 誤差圈直徑（佔地圖寬度的 %）：示意地圖寬度涵蓋 2×SPAN 度經度，近似換算即可
  const accuracyWidth =
    userLocation && userAccuracy
      ? ((2 * userAccuracy) / (111320 * Math.cos((userLocation.lat * Math.PI) / 180)) / (2 * SPAN)) * 100
      : 0;
  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[linear-gradient(0deg,#e2e8f0_1px,transparent_1px),linear-gradient(90deg,#e2e8f0_1px,transparent_1px)] bg-[size:40px_40px] bg-slate-100"
      onClick={(e) => {
        if (!onPick) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * 100;
        const py = ((e.clientY - rect.top) / rect.height) * 100;
        onPick({
          lat: center.lat + ((50 - py) / 50) * SPAN,
          lng: center.lng + ((px - 50) / 50) * SPAN,
        });
      }}
    >
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-white/80 px-2 py-1 text-[11px] text-slate-500">
        {t.map.schematic}
      </div>

      {/* 煙味回報 */}
      {smellReports?.filter(hasValidCoords).map((r) => {
        const { x, y } = project({ lat: r.lat, lng: r.lng }, center);
        return (
          <span
            key={r.id}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-smell/50 ring-2 ring-smell/20"
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        );
      })}

      {/* 定位誤差圈 */}
      {userXY && accuracyWidth > 0 && (
        <span
          data-testid="user-accuracy"
          className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border"
          style={{
            left: `${userXY.x}%`,
            top: `${userXY.y}%`,
            width: `${accuracyWidth}%`,
            backgroundColor: `rgb(59 130 246 / ${ACCURACY_STYLE.fillOpacity})`,
            borderColor: `rgb(59 130 246 / ${ACCURACY_STYLE.strokeOpacity})`,
          }}
        />
      )}

      {/* 使用者位置（僅在真正定位成功時顯示） */}
      {userXY && (
        <span
          data-testid="user-location"
          className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-500 shadow"
          style={{ left: `${userXY.x}%`, top: `${userXY.y}%` }}
          title={userAccuracy ? t.map.youAccuracy(Math.round(userAccuracy)) : t.map.you}
        />
      )}

      {/* 吸菸區標記 */}
      {areas.filter(hasValidCoords).map((a) => {
        const { x, y } = project({ lat: a.lat, lng: a.lng }, center);
        const selected = selectedId === a.id;
        return (
          <button
            key={a.id}
            onClick={(e) => { e.stopPropagation(); onSelectArea?.(a.id); }}
            className={`absolute -translate-x-1/2 -translate-y-full transition ${selected ? 'z-10 scale-125' : ''}`}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={a.name}
          >
            <svg width="26" height="34" viewBox="0 0 26 34" aria-hidden>
              <path
                d="M13 0C5.8 0 0 5.8 0 13c0 9 13 21 13 21s13-12 13-21C26 5.8 20.2 0 13 0z"
                fill={selected ? '#dc2626' : a.source === 'official' ? '#0b7575' : '#d97706'}
                stroke="#fff"
                strokeWidth="2"
              />
              <circle cx="13" cy="13" r="4.5" fill="#fff" />
            </svg>
          </button>
        );
      })}

      {/* 地標（捷運站） */}
      {landmark && (() => {
        const { x, y } = project(landmark, center);
        return (
          <span
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <LandmarkBadge label={landmark.label} />
          </span>
        );
      })()}

      {/* 回報選取的點 */}
      {pickedPoint && (() => {
        const { x, y } = project(pickedPoint, center);
        return (
          <span
            data-testid="picked-point"
            className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-white bg-smell shadow"
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        );
      })()}
    </div>
  );
}

/** 地標標籤（捷運站）：深色小膠囊，與吸菸區圖釘區隔 */
function LandmarkBadge({ label }: { label: string }) {
  return (
    <span
      data-testid="landmark"
      className="flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white shadow-lg ring-2 ring-white"
    >
      <span aria-hidden>🚇</span>
      {label}
    </span>
  );
}
