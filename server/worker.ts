/** Entry point on Cloudflare: /api/room/CODE goes to that friendly room, the rest of /api/... to the Hub, everything else is the website itself (dist/). */
import { Hub } from './hub.ts';
import { Room } from './room.ts';

export { Hub, Room };
export interface Env {
  HUB: DurableObjectNamespace<Hub>;
  ROOM: DurableObjectNamespace<Room>;
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // Only our own pages may talk to it. (While developing, the page comes from another port of this computer.)
    const origin = request.headers.get('Origin');
    const local = url.hostname === 'localhost' && /^http:\/\/localhost:\d+$/.test(origin ?? '');
    if (origin && origin !== url.origin && !local) return new Response('Not allowed', { status: 403 });
    const room = /^\/api\/room\/([A-Z0-9]{5})$/.exec(url.pathname)?.[1];
    if (room) return env.ROOM.get(env.ROOM.idFromName(room)).fetch(request);
    const headers = new Headers(request.headers);
    // Where they roughly are (Cloudflare knows), to find someone nearby. Never told to anyone.
    headers.set('x-lat', String(request.cf?.latitude ?? ''));
    headers.set('x-lon', String(request.cf?.longitude ?? ''));
    headers.set('x-ip', request.headers.get('CF-Connecting-IP') ?? 'local');
    const answer = await env.HUB.get(env.HUB.idFromName('hub')).fetch(new Request(request, { headers }));
    if (answer.webSocket) return answer;
    // (the website's own files get theirs from public/_headers)
    const safe = new Response(answer.body, answer);
    safe.headers.set('X-Content-Type-Options', 'nosniff');
    safe.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (!safe.headers.has('Cache-Control')) safe.headers.set('Cache-Control', 'no-store');
    return safe;
  },
} satisfies ExportedHandler<Env>;
