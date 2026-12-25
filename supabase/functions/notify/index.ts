// 웹 푸시 알림 함수.
// - GET: 구독에 쓰는 공개 키(VAPID)를 돌려줍니다.
// - POST {kind: 'daily'} + x-cron-secret: 매일 오후 6시(한국 시간, pg_cron). 내일 일정이 있으면 출조 알림, 토요일에는 평점 대기 알림을 보냅니다.
// - POST {test: endpoint} + 로그인 토큰: 방금 켠 기기로 테스트 알림을 보냅니다.
// 필요한 비밀 값: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET (supabase secrets set)
import webpush from 'npm:web-push@3.6.7';
import postgres from 'npm:postgres@3.4.7';

const env = (name: string) => Deno.env.get(name) ?? '';
const sql = postgres(env('SUPABASE_DB_URL'), { prepare: false, max: 1 });
webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Subscription = { endpoint: string; p256dh: string; auth: string };
type Message = { title: string; body: string; url: string; tag: string };

/** 한국 시간 기준 날짜(YYYY-MM-DD)와 요일. offset은 며칠 뒤인지입니다. */
const kst = (offset = 0) => {
  const date = new Date(Date.now() + 9 * 3_600_000 + offset * 86_400_000);
  return { key: date.toISOString().slice(0, 10), day: date.getUTCDay() };
};

/** 다시 보내기 전에 기다리는 시간(ms). 예약 알림은 하루 한 번이라, 푸시 서비스의 일시 오류 한 번에 그날 알림이 빠지지 않게 합니다. */
const RETRY_WAITS = [1000, 5000];
/** 이만큼 지났으면 다시 보내지 않습니다. 함수의 실행 제한(무료 150초)을 넘겨 다음 알림까지 못 보내는 일을 막습니다. */
const RETRY_BUDGET = 40_000;

/** 한 기기로 보냅니다. 일시 오류(429·5xx·연결 실패)만 다시 보내고, 나머지 오류는 바로 던집니다. */
const push = async ({ endpoint, p256dh, auth }: Subscription, payload: string) => {
  const started = Date.now();
  for (const wait of [...RETRY_WAITS, null]) {
    try {
      return await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, { TTL: 12 * 3600, urgency: 'normal', timeout: 10_000 });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (wait === null || Date.now() - started > RETRY_BUDGET || (status && status !== 429 && status < 500)) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
};

/** 모든 기기로 함께 보내(느린 한 기기가 나머지를 막지 않게), 없어진 구독(404·410)은 지웁니다. expired는 지운 구독 수입니다. */
const send = async (subscriptions: Subscription[], message: Message) => {
  let sent = 0;
  let expired = 0;
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await push(subscription, JSON.stringify(message));
        sent += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await sql`delete from public.push_subscriptions where endpoint = ${subscription.endpoint}`;
          expired += 1;
        } else console.error('push failed', status, (error as Error).message);
      }
    }),
  );
  return { sent, expired };
};

const dailyMessages = async (): Promise<Message[]> => {
  const messages: Message[] = [];
  const tomorrow = kst(1).key;
  const events = await sql<{ title: string; start_time: string | null; place: string | null; gear: number }[]>`
    select e.title, e.start_time::text as start_time, p.name as place, coalesce(cardinality(e.gear_ids), 0)::int as gear
    from public.events e left join public.places p on p.id = e.place_id
    where e.date = ${tomorrow}
    order by e.start_time nulls last`;
  if (events.length) {
    messages.push({
      title: '내일 출조',
      // 시작 시간은 쓰지 않습니다(사용자 요청). 챙길 물품이 있으면 개수를 붙입니다.
      body: events.map((event) => [event.title, event.place, event.gear ? `챙길 물품 ${event.gear}개` : ''].filter(Boolean).join(' · ')).join('\n'),
      // 누르면 그날 일정으로 가서 챙길 물품 체크리스트를 바로 보여 줍니다.
      url: `/schedule?date=${tomorrow}${events.some((event) => event.gear) ? '&focus=gear' : ''}`,
      tag: `trip-${tomorrow}`,
    });
  }
  // 토요일 저녁에는 함께 다녀왔는데 한 사람만 평점을 준 기록을 알려 줍니다. 혼자 다녀온 기록(solo_angler)은 그 사람의 평점이 곧 평점이라 셈하지 않습니다.
  if (kst().day === 6) {
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from public.records r
      where r.solo_angler is null
        and ((select count(*) from jsonb_object_keys(r.angler_ratings)) = 1
          or exists (select 1 from public.menu_items m where m.record_id = r.id and (select count(*) from jsonb_object_keys(m.angler_ratings)) = 1))`;
    if (count) messages.push({ title: '평점 대기', body: `한 사람만 평점을 준 기록이 ${count}건 있습니다.`, url: '/schedule', tag: 'pending-ratings' });
  }
  return messages;
};

/** 로그인 토큰이 멤버의 것인지 확인합니다. */
const isMember = async (request: Request) => {
  const response = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: request.headers.get('Authorization') ?? '', apikey: request.headers.get('apikey') ?? env('SUPABASE_ANON_KEY') },
  });
  if (!response.ok) return false;
  const user = (await response.json()) as { id?: string };
  if (!user.id) return false;
  const rows = await sql`select 1 from public.members where user_id = ${user.id} and role = 'member'`; // 게스트는 알림을 켤 수 없습니다.
  return rows.length > 0;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (request.method === 'GET') return json({ publicKey: env('VAPID_PUBLIC_KEY') });
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const body = (await request.json().catch(() => ({}))) as { kind?: string; test?: string };

  if (body.kind === 'daily') {
    if (!env('CRON_SECRET') || request.headers.get('x-cron-secret') !== env('CRON_SECRET')) return json({ error: 'forbidden' }, 403);
    const messages = await dailyMessages();
    const subscriptions = messages.length ? await sql<Subscription[]>`select endpoint, p256dh, auth from public.push_subscriptions` : [];
    let sent = 0;
    for (const message of messages) sent += (await send(subscriptions, message)).sent;
    return json({ messages: messages.length, sent });
  }

  if (body.test) {
    if (!(await isMember(request))) return json({ error: 'forbidden' }, 403);
    const subscriptions = await sql<Subscription[]>`select endpoint, p256dh, auth from public.push_subscriptions where endpoint = ${body.test}`;
    if (!subscriptions.length) return json({ error: 'not subscribed' }, 404);
    const result = await send(subscriptions, { title: '낚고먹고 알림', body: '알림을 켰습니다. 출조 전날 오후 6시에 알려 드릴게요.', url: '/schedule', tag: 'test' });
    return json(result);
  }
  return json({ error: 'bad request' }, 400);
});
