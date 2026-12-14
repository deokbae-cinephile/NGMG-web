// Supabase와 Kakao SDK 응답을 흉내 내는 가짜 서버입니다. Playwright(fake-backend.ts)와 배포용 데모(demo-entry.ts)가 함께 씁니다.
import { aggregate } from './fake-aggregates.ts';
export type Row = Record<string, unknown> & { id: string };
export type Seed = Partial<Record<'places' | 'records' | 'record_photos' | 'fish_catches' | 'menu_items' | 'gear_sets' | 'gear_set_items' | 'angler_gear' | 'events' | 'checklist_items' | 'members', Row[]>>;

export type FakeRequest = { method: string; url: string; accept: string; body: unknown };
export type FakeResponse = { status: number; contentType: string; body: string };

export const KAKAO_SDK = `
  document.head.insertAdjacentHTML('beforeend', '<style>[data-demo]{position:relative;overflow:hidden;background:#d4d4d4}[data-demo]::after{content:attr(data-demo);position:absolute;right:8px;bottom:8px;padding:2px 6px;background:#030302;color:#fdf4df;font-size:12px}</style>');
  (() => {
    class LatLng { constructor(a, b) { this.a = a; this.b = b; } getLat() { return this.a; } getLng() { return this.b; } }
    const listeners = {};
    class Map {
      constructor(el) {
        this.el = el;
        window.__maps = (window.__maps || 0) + 1; // 지도를 몇 번 만들었는지 검사합니다(다시 열 때는 다시 씀).
        el.dataset.demo = '가짜 지도 · Kakao 키 연결 전';
        el.addEventListener('click', (e) => {
          if (e.target !== el) return;
          const box = el.getBoundingClientRect();
          const latitude = 38.6 - ((e.clientY - box.top) / box.height) * 5.6;
          const longitude = 125.5 + ((e.clientX - box.left) / box.width) * 4.5;
          listeners.click?.({ latLng: new LatLng(latitude, longitude) });
        });
      }
      getCenter() { return new LatLng(36, 127); } getLevel() { return 13; }
      relayout() {} panTo() {} setCenter() {} setMapTypeId() {} setLevel() {}
      getBounds() { return { getNorthEast: () => new LatLng(38.6, 130), getSouthWest: () => new LatLng(33, 125.5) }; }
    }
    class CustomOverlay {
      constructor(o) {
        this.o = o;
        (window.__overlayClasses ||= []).push(o.content.className || ''); // 지도에 올릴 때의 핀 모양(크기를 재는 순간)을 검사합니다.
        if (!o.map) return;
        o.content.style.position = 'absolute';
        o.content.style.left = ((o.position.getLng() - 125.5) / 4.5) * 100 + '%';
        o.content.style.top = ((38.6 - o.position.getLat()) / 5.6) * 100 + '%';
        o.map.el.appendChild(o.content);
      }
      setMap(map) { if (!map) this.o.content.remove(); }
      setPosition(position) { this.o.position = position; this.o.content.style.left = ((position.getLng() - 125.5) / 4.5) * 100 + '%'; this.o.content.style.top = ((38.6 - position.getLat()) / 5.6) * 100 + '%'; }
    }
    class MarkerClusterer {
      constructor({ map, markers = [] }) { this.map = map; this.items = []; this.addMarkers(markers); }
      addMarkers(markers) {
        markers.forEach((m) => {
          const pin = m.o.content;
          pin.style.position = 'absolute';
          pin.style.left = ((m.o.position.getLng() - 125.5) / 4.5) * 100 + '%';
          pin.style.top = ((38.6 - m.o.position.getLat()) / 5.6) * 100 + '%';
          this.items.push(this.map.el.appendChild(pin));
        });
        (window.__clusterers ||= new Set()).add(this); // 지도에 붙어 있는 묶음 수를 검사합니다.
      }
      clear() { this.items.forEach((i) => i.remove()); this.items = []; }
      setMap(map) { if (!map) { this.clear(); window.__clusterers?.delete(this); } }
    }
    const Status = { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT' };
    class Places {
      keywordSearch(q, cb) {
        q === '없는곳' ? cb([], Status.ZERO_RESULT) : cb([
          { place_name: q + ' 방파제', road_address_name: '', address_name: '전남 여수시 삼산면', x: '127.3', y: '34.0', category_group_code: '' },
          { place_name: q + ' 횟집', road_address_name: '전남 여수시 횟집로 1', address_name: '', x: '127.4', y: '34.1', category_group_code: 'FD6' },
        ], Status.OK);
      }
    }
    class Geocoder { coord2Address(_x, _y, cb) { cb([{ address: { address_name: '전남 고흥군' } }], Status.OK); } }
    window.kakao = { maps: { load: (cb) => cb(), LatLng, Map, CustomOverlay, MarkerClusterer, MapTypeId: { ROADMAP: 1, HYBRID: 3 },
      event: { addListener: (_t, name, cb) => { listeners[name] = cb; }, removeListener: () => {} },
      services: { Places, Geocoder, Status } } };
  })();
`;

export const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="4" height="4" fill="#bdbdbd"/><path d="M0 3l1.5-1.5L3 3l.5-.5L4 3v1H0z" fill="#8c8c8c"/></svg>';

const RECORD_DEFAULTS = {
  memo: '', catches: '', rating: null, event_id: null, people: null, price: null, day_order: 0, created_at: '2026-01-01T00:00:00Z',
  companions: '', gear: '', rig: '', bait: '', weather: '', tide: '', wind: '', water_temp: '', menu: '', gear_sets: [], angler_ratings: {}, solo_angler: null,
};
const DEFAULTS: Record<string, Record<string, unknown>> = {
  places: { memo: '', address: '', photo_path: null, open_time: null, close_time: null, closed_days: [], created_at: '2026-01-01T00:00:00Z' },
  records: RECORD_DEFAULTS,
  events: { memo: '', end_time: null, place_id: null, gear_set_ids: [], gear_ids: [], packed_gear_ids: [], day_order: 0 },
  checklist_items: { checked: false },
  angler_gear: { category: '기타', subcategory: '', brand: '', memo: '', photo_path: null, position: 0, created_at: '2026-01-01T00:00:00Z' },
  fish_catches: { species: '', photo_path: null, extra_photo_paths: [], position: 0, created_at: '2026-01-01T00:00:00Z' },
  menu_items: { price: null, rating: null, angler_ratings: {}, photo_path: null, extra_photo_paths: [], position: 0, created_at: '2026-01-01T00:00:00Z' },
  gear_sets: { position: 0, created_at: '2026-01-01T00:00:00Z' },
  gear_set_items: { position: 0 },
};

const json = (body: unknown, status = 200): FakeResponse => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

export const session = () => ({
  access_token: `h.${btoa(JSON.stringify({ sub: 'u1', exp: 4102444800 }))}.s`,
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  user: { id: 'u1', aud: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' },
});

export const createFakeServer = (seed: Seed = {}) => {
  // DB 트리거처럼 끝 날짜가 없으면 시작 날짜로 채웁니다.
  const withEndDate = (table: string, row: Row): Row =>
    table === 'events' ? { ...row, end_date: row.end_date ?? row.date } : table === 'records' ? { ...row, end_date: row.end_date ?? row.visited_on } : row;
  // DB 트리거(keep_packed_in_gear)처럼 챙김 표시는 챙길 장비에 있는 것만 남깁니다.
  const keepPacked = (table: string, row: Row): Row => {
    if (table === 'events' && Array.isArray(row.gear_ids)) row.packed_gear_ids = ((row.packed_gear_ids as string[]) ?? []).filter((id) => (row.gear_ids as string[]).includes(id));
    return row;
  };
  const withDefaults = (table: string, rows: Row[] = []) => rows.map((row) => withEndDate(table, { ...DEFAULTS[table], ...row }));
  const db: Record<string, Row[]> = Object.fromEntries(
    ['places', 'records', 'record_photos', 'fish_catches', 'menu_items', 'gear_sets', 'gear_set_items', 'angler_gear', 'events', 'checklist_items', 'members', 'client_errors'].map((table) => [table, withDefaults(table, seed[table as keyof Seed])]),
  );
  // 로그인한 가짜 계정(u1)은 따로 정하지 않으면 멤버입니다(게스트 시험은 members를 넘깁니다).
  if (!seed.members) db.members = [{ id: 'm-u1', user_id: 'u1', role: 'member' }];
  const removedFiles: string[] = [];
  let nextId = 1;

  // place.kind, records.place_id처럼 연결된 테이블의 값을 읽습니다.
  const read = (row: Row, key: string) => {
    const [relation, column = ''] = key.split('.');
    if (!column) return row[key];
    if (relation === 'place') return db.places!.find((item) => item.id === row.place_id)?.[column];
    return db.records!.find((item) => item.id === row.record_id)?.[column];
  };

  const embed = (table: string, row: Row, select = ''): Row => {
    const place = db.places!.find((item) => item.id === row.place_id) ?? null;
    if (table === 'events') return { ...row, place };
    if (table === 'records') {
      // 실서버처럼 select에 적은 칸만 돌려줍니다. 칸을 빠뜨린 조회를 테스트가 잡도록 합니다.
      const of = (name: string, list: Row[]) => {
        const rows = list.filter((item) => item.record_id === row.id);
        const columns = new RegExp(`(?:^|[,(])(?:\\w+:)?${name}\\(([^()]*)\\)`).exec(select)?.[1];
        return columns && !columns.includes('*') ? rows.map((item) => Object.fromEntries(columns.split(',').map((column) => [column.trim(), item[column.trim()]]))) : rows;
      };
      return { ...row, place, photos: of('record_photos', db.record_photos!), fish: of('fish_catches', db.fish_catches!), menu_items: of('menu_items', db.menu_items!) };
    }
    if (table === 'gear_sets') return { ...row, items: db.gear_set_items!.filter((item) => item.set_id === row.id) };
    if (table === 'fish_catches' || table === 'menu_items') {
      const record = db.records!.find((item) => item.id === row.record_id);
      return { ...row, record: { ...record, place: db.places!.find((item) => item.id === record?.place_id) } };
    }
    return row;
  };

  const apply = (rows: Row[], params: URLSearchParams) => {
    let result = [...rows];
    params.forEach((value, key) => {
      if (['select', 'order', 'offset', 'limit', 'columns', 'on_conflict'].includes(key)) return;
      const [op, operand = ''] = [value.slice(0, value.indexOf('.')), value.slice(value.indexOf('.') + 1)];
      if (op === 'eq') result = result.filter((row) => String(read(row, key)) === operand);
      if (op === 'neq') result = result.filter((row) => String(read(row, key)) !== operand);
      if (op === 'gte') result = result.filter((row) => String(read(row, key)) >= operand);
      if (op === 'lte') result = result.filter((row) => String(read(row, key)) <= operand);
      if (op === 'cs' && operand.startsWith('[{')) {
        // jsonb 배열 포함: 원하는 객체마다 필드가 모두 같은 항목이 있어야 합니다.
        const wanted = JSON.parse(operand) as Row[];
        result = result.filter((row) => {
          const list = read(row, key);
          return Array.isArray(list) && wanted.every((item) => list.some((entry: Row) => Object.entries(item).every(([field, expected]) => entry[field] === expected)));
        });
      } else if (op === 'cs') {
        const wanted = operand.slice(1, -1).split(',').map((item) => item.replaceAll('"', ''));
        result = result.filter((row) => {
          const list = read(row, key);
          return Array.isArray(list) && wanted.every((item) => list.includes(item));
        });
      }
      if (op === 'ilike') result = result.filter((row) => String(read(row, key)).toLowerCase().includes(operand.replaceAll('%', '').toLowerCase()));
      if (op === 'not' && operand === 'is.null') result = result.filter((row) => row[key] != null);
      if (op === 'in') {
        const list = operand.slice(1, -1).split(',').map((item) => item.replaceAll('"', ''));
        result = result.filter((row) => list.includes(String(row[key])));
      }
    });
    return result;
  };

  // path는 Supabase 주소 뒤의 경로입니다. (/auth/v1/token, /rest/v1/places 등)
  const handle = (path: string, request: FakeRequest): FakeResponse => {
    const url = new URL(request.url);
    const { method } = request;
    if (method === 'OPTIONS') return json({});

    if (path.startsWith('/auth/v1/token')) {
      const body = request.body as { password?: string };
      return body.password === 'wrong' ? json({ error: 'invalid_grant', msg: 'bad' }, 400) : json(session());
    }
    if (path.startsWith('/auth/v1/logout')) return json({});
    if (path.startsWith('/auth/v1/user')) {
      if (method === 'PUT' && (request.body as { password?: string }).password === 'same-password') return json({ code: 'same_password', msg: 'same' }, 422);
      return json(session().user);
    }

    if (path.startsWith('/storage/v1/object/sign/')) {
      const { paths } = request.body as { paths: string[] };
      // 실제 서버처럼 상대 경로를 줍니다. SDK가 앞에 Storage 주소를 붙입니다.
      return json(paths.map((item: string) => ({ path: item, signedURL: `/object/fake-photo/${item}?token=t`, error: null })));
    }
    if (path.startsWith('/storage/v1/object/fake-photo/')) {
      return { status: 200, contentType: 'image/svg+xml', body: PHOTO };
    }
    if (method === 'DELETE' && path.startsWith('/storage/v1/object')) {
      removedFiles.push(...(request.body as { prefixes: string[] }).prefixes);
      return json([]);
    }
    if (path.startsWith('/storage/v1/object')) return json({ Key: path, Id: 'x', path });

    // 집계 함수(place_ratings·year_stats·fish_dex 등): fake-aggregates.ts가 같은 규칙으로 셉니다.
    const rpc = /\/rest\/v1\/rpc\/(\w+)$/.exec(path);
    if (rpc && (method === 'GET' || method === 'POST')) {
      // 읽기 함수는 GET(?target_year=2026)으로 부릅니다.
      const args = method === 'GET' ? Object.fromEntries(url.searchParams) : (request.body ?? {});
      const result = aggregate(db, rpc[1]!, args);
      if (result !== undefined) return json(result);
    }

    // 하루 순서 함수(reorder_records·reorder_events): ids 순서대로 day_order를 0, 1, 2…로 바꿉니다.
    const reorder = /\/rest\/v1\/rpc\/reorder_(records|events)$/.exec(path);
    if (method === 'POST' && reorder) {
      const { ids } = request.body as { ids: string[] };
      ids.forEach((id, index) => {
        const row = db[reorder[1]!]!.find((item) => item.id === id);
        if (row) row.day_order = index;
      });
      return json(null);
    }

    // 기록 저장 함수(save_record): DB처럼 충돌을 확인한 뒤 기록(보낸 칸만)·사진 줄·물고기·음식을 한꺼번에 바꿉니다.
    if (method === 'POST' && path.endsWith('/rest/v1/rpc/save_record')) {
      const args = request.body as { payload: Row; base_updated_at?: string | null; force?: boolean; removed_photo_ids?: string[]; photos?: Row[]; fish?: Row[]; removed_fish_ids?: string[]; menu?: Row[]; removed_menu_ids?: string[] };
      const id = args.payload.id as string;
      const existing = db.records!.find((row) => row.id === id);
      if (existing && args.base_updated_at && !args.force && new Date(existing.updated_at as string).getTime() !== new Date(args.base_updated_at).getTime()) {
        return json({ code: 'P0001', message: 'record_conflict', details: existing.updated_at, hint: null }, 400);
      }
      const updatedAt = new Date(Date.now() + nextId++).toISOString(); // DB 트리거처럼 저장할 때마다 바뀝니다.
      if (existing) Object.assign(existing, args.payload, { updated_at: updatedAt });
      else db.records!.push(withEndDate('records', { ...DEFAULTS.records, ...args.payload, updated_at: updatedAt } as Row));
      const upsert = (table: string, rows: Row[] = [], removed: string[] = [], key = 'id') => {
        db[table] = db[table]!.filter((row) => !(row.record_id === id && removed.includes(row.id as string)));
        rows.forEach((value) => {
          const row = { ...DEFAULTS[table], ...value, id: value.id ?? `gen-${nextId++}`, record_id: id } as Row;
          const index = db[table]!.findIndex((item) => item[key] === row[key]);
          if (index >= 0) db[table]![index] = { ...row, id: key === 'id' ? row.id : db[table]![index]!.id };
          else db[table]!.push(row);
        });
      };
      upsert('record_photos', args.photos, args.removed_photo_ids, 'storage_path');
      upsert('fish_catches', args.fish, args.removed_fish_ids);
      upsert('menu_items', args.menu, args.removed_menu_ids);
      return json(updatedAt);
    }

    // 챙김 표시 함수(set_packed_gear): 장비 하나만 넣거나 뺍니다.
    if (method === 'POST' && path.endsWith('/rest/v1/rpc/set_packed_gear')) {
      const { event_id, gear_id, packed } = request.body as { event_id: string; gear_id: string; packed: boolean };
      const event = db.events!.find((row) => row.id === event_id);
      if (!event) return json(null);
      const list = (event.packed_gear_ids as string[]) ?? [];
      if (packed && (event.gear_ids as string[]).includes(gear_id)) event.packed_gear_ids = list.includes(gear_id) ? list : [...list, gear_id];
      if (!packed) event.packed_gear_ids = list.filter((id) => id !== gear_id);
      return json(event.packed_gear_ids);
    }

    // 기록 검색 함수(search_records): DB처럼 조과·메모·음식·동행 글, 잡은 물고기의 어종, 장소 이름에서 찾고, 뒤는 records 표를 읽을 때와 같습니다.
    const searching = method === 'GET' && path.endsWith('/rest/v1/rpc/search_records');
    const keyword = (url.searchParams.get('keyword') ?? '').trim().toLowerCase();
    const has = (value: unknown) => String(value ?? '').toLowerCase().includes(keyword);
    const found = (record: Row) =>
      ['catches', 'memo', 'menu', 'companions'].some((column) => has(record[column])) ||
      db.fish_catches!.some((fish) => fish.record_id === record.id && has(fish.species)) ||
      has(db.places!.find((place) => place.id === record.place_id)?.name);

    const table = searching ? 'records' : (path.split('/rest/v1/')[1] ?? '');
    const rows = searching ? db.records!.filter(found) : db[table];
    if (!rows) return json({ message: `unknown ${table}` }, 404);
    const params = new URLSearchParams(url.searchParams);
    params.delete('keyword'); // 함수 인자는 조건이 아닙니다.

    if (method === 'GET') {
      let result = apply(rows, params);
      const order = params.get('order');
      if (order) {
        for (const part of order.split(',').reverse()) {
          const [column = '', direction] = part.split('.');
          result = [...result].sort((a, b) => {
            const compare = String(a[column]).localeCompare(String(b[column]));
            return direction === 'desc' ? -compare : compare;
          });
        }
      }
      const offset = Number(params.get('offset') ?? 0);
      const limit = params.get('limit');
      if (limit) result = result.slice(offset, offset + Number(limit));
      result = result.map((row) => embed(table, row, params.get('select') ?? ''));
      const columns = params.get('select') ?? '*';
      if (!/[*(]/.test(columns)) {
        result = result.map((row) => Object.fromEntries(columns.split(',').map((column) => [column, row[column]])) as Row);
      }
      const single = request.accept.includes('vnd.pgrst.object');
      return json(single ? result[0] : result);
    }
    if (method === 'POST') {
      const body = request.body;
      const created = ([body].flat() as Row[]).map((value: Row) => {
        const defaults = DEFAULTS[table] ?? {};
        const row = keepPacked(table, withEndDate(table, { ...defaults, ...value, id: value.id ?? `gen-${nextId++}` }));
        if (table === 'records') row.updated_at = new Date(Date.now() + nextId++).toISOString(); // DB 트리거처럼 저장할 때마다 바뀝니다.
        const index = rows.findIndex((item) => item.id === row.id || (item.storage_path && item.storage_path === value.storage_path));
        if (index >= 0) rows[index] = row;
        else rows.push(row);
        return row;
      });
      const single = request.accept.includes('vnd.pgrst.object');
      return json(single ? created[0] : created, 201);
    }
    if (method === 'PATCH') {
      const updated = apply(rows, params).map((row) => keepPacked(table, Object.assign(row, request.body)));
      const single = request.accept.includes('vnd.pgrst.object');
      return json(single ? updated[0] : updated);
    }
    if (method === 'DELETE') {
      const removed = apply(rows, params);
      db[table] = rows.filter((row) => !removed.includes(row));
      if (table === 'places') {
        const ids = removed.map((row) => row.id);
        db.records = db.records!.filter((row) => !ids.includes(row.place_id as string));
        db.events!.forEach((row) => {
          if (ids.includes(row.place_id as string)) row.place_id = null;
        });
      }
      return json([]);
    }
    return json({}, 405);
  };

  return Object.assign(db, { removedFiles, handle });
};
