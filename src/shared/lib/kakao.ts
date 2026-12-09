// Kakao SDK는 공식 타입이 없어 사용할 부분만 정의하고, 응답 형상은 직접 검증합니다.

/** 위도·경도 좌표. SDK가 반환하는 좌표 객체에서 사용하는 메서드만 정의합니다. */
export type KakaoLatLng = {
  getLat(): number;
  getLng(): number;
};

/** 지도에 지금 보이는 영역. 남서·북동 모서리 좌표에서 중심을 얻습니다. */
export type KakaoBounds = {
  getCenter(): KakaoLatLng;
  getNorthEast(): KakaoLatLng;
  getSouthWest(): KakaoLatLng;
};

/** 지도 인스턴스. 카카오 SDK가 반환하는 객체에서 사용하는 메서드만 타입으로 정의합니다. */
export type KakaoMapInstance = {
  getCenter(): KakaoLatLng;
  getLevel(): number;
  setLevel(level: number): void;
  relayout(): void;
  setCenter(latlng: KakaoLatLng): void;
  panTo(latlng: KakaoLatLng): void;
  panBy(x: number, y: number): void;
  getBounds(): KakaoBounds;
};

/** 지도 클릭 등 SDK 이벤트에서 넘겨주는 객체. 좌표 정보만 사용합니다. */
export type KakaoMouseEvent = {
  latLng: KakaoLatLng;
};

/** 마커 묶음(클러스터러). addMarkers로 핀을 넣고, clear·setMap으로 관리합니다. */
export type KakaoMarkerClusterer = {
  addMarkers(markers: unknown[]): void;
  clear(): void;
  setMap(map: KakaoMapInstance | null): void;
};

/** 지도 위에 올리는 커스텀 오버레이. 위치와 내용을 직접 관리합니다. */
export type KakaoCustomOverlay = {
  setPosition(position: KakaoLatLng): void;
  setMap(map: KakaoMapInstance | null): void;
};

/** 장소 검색 서비스. keywordSearch로 목적지를, coord2Address로 주소를 얻습니다. */
type KakaoPlacesService = {
  keywordSearch: (query: string, callback: (data: unknown, status: string) => void) => void;
};

/** 주소 변환 서비스. coord2Address로 좌표→주소를 얻습니다. */
type KakaoGeocoderService = {
  coord2Address: (longitude: number, latitude: number, callback: (result: unknown, status: string) => void) => void;
};

/** SDK가 전역에 등록하는 kakao 객체. maps에서 services·event·Map 등 사용 가능한 엔트리포인트에 접근합니다. */
export type Kakao = {
  maps: {
    load: (callback: () => void) => void;
    Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMapInstance;
    LatLng: new (latitude: number, longitude: number) => KakaoLatLng;
    MarkerClusterer: new (options: {
      map: KakaoMapInstance;
      averageCenter?: boolean;
      minLevel?: number;
      calculator?: number[];
      styles?: unknown[];
      texts?: (count: number) => string;
    }) => KakaoMarkerClusterer;
    CustomOverlay: new (options: {
      map?: KakaoMapInstance;
      position: KakaoLatLng;
      content?: HTMLElement;
      xAnchor?: number;
      yAnchor?: number;
      zIndex?: number;
      clickable?: boolean;
    }) => KakaoCustomOverlay;
    event: {
      addListener: (target: unknown, type: string, handler: (event: KakaoMouseEvent) => void) => void;
      removeListener: (target: unknown, type: string, handler: (event: KakaoMouseEvent) => void) => void;
    };
    services: {
      Places: new () => KakaoPlacesService;
      Geocoder: new () => KakaoGeocoderService;
      Status: { OK: string; ZERO_RESULT: string; [key: string]: string };
    };
  };
};

declare global {
  interface Window {
    kakao: Kakao;
  }
}

let loading: Promise<Kakao> | undefined;

export const loadKakao = (): Promise<Kakao> => {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const key = import.meta.env.VITE_KAKAO_MAP_KEY;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&libraries=services,clusterer&autoload=false`;
    script.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
    script.onerror = () => {
      loading = undefined; // 다음 시도에서 다시 불러옵니다.
      reject(new Error('지도를 불러오지 못했습니다.'));
    };
    document.head.append(script);
  });
  return loading;
};

export type KakaoPlace = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isRestaurant: boolean;
};

// 장소 검색 결과 한 건. SDK에 공식 타입이 없어 필요한 필드만 정의합니다.
type KakaoPlaceItem = {
  place_name: string;
  address_name: string;
  road_address_name?: string;
  x: string | number;
  y: string | number;
  category_group_code?: string;
};

// 좌표→주소 변환 결과 한 건. 두 주소 모두 옵션이므로 선택 필드로 둡니다.
type KakaoAddressItem = {
  road_address?: { address_name: string };
  address?: { address_name: string };
};

// 타입 가드: 장소 검색 결과 항목에 place_name이 있는지 확인합니다.
function isPlaceItem(value: unknown): value is KakaoPlaceItem {
  return typeof value === 'object' && value !== null && 'place_name' in value;
}

// 타입 가드: 주소 변환 결과 항목이 주소 정보를 담은 객체인지 확인합니다.
function isAddressItem(value: unknown): value is KakaoAddressItem {
  return typeof value === 'object' && value !== null;
}

export const searchKakaoPlaces = async (query: string): Promise<KakaoPlace[]> => {
  const kakao = await loadKakao();
  return new Promise((resolve, reject) => {
    new kakao.maps.services.Places().keywordSearch(query, (data: unknown, status: string) => {
      if (status === kakao.maps.services.Status.ZERO_RESULT) return resolve([]);
      if (status !== kakao.maps.services.Status.OK) return reject(new Error('장소를 검색하지 못했습니다.'));
      const items: KakaoPlaceItem[] = Array.isArray(data) ? data.filter(isPlaceItem) : [];
      resolve(
        items.map((item) => ({
          name: item.place_name,
          address: item.road_address_name || item.address_name,
          latitude: Number(item.y),
          longitude: Number(item.x),
          isRestaurant: item.category_group_code === 'FD6' || item.category_group_code === 'CE7',
        })),
      );
    });
  });
};

export const findAddress = async (latitude: number, longitude: number): Promise<string> => {
  const kakao = await loadKakao();
  return new Promise((resolve) => {
    new kakao.maps.services.Geocoder().coord2Address(longitude, latitude, (result: unknown, status: string) => {
      const items: KakaoAddressItem[] = Array.isArray(result) ? result.filter(isAddressItem) : [];
      const first = status === kakao.maps.services.Status.OK ? items[0] : undefined;
      resolve(first?.road_address?.address_name ?? first?.address?.address_name ?? '');
    });
  });
};
