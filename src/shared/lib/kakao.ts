// Kakao SDK는 공식 타입이 없어 사용할 부분만 정의하고, 응답 형상은 직접 검증합니다.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Kakao = any;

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
