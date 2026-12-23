/** Entry point on Cloudflare: /api/... goes to the Hub, everything else is the website itself (dist/). */
import { Hub } from './hub.ts';

export { Hub };
export interface Env {
  HUB: DurableObjectNamespace<Hub>;
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // Only our own pages may talk to it.
    const origin = request.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host && !/^http:\/\/localhost:\d+$/.test(origin)) return new Response('Not allowed', { status: 403 });
    const headers = new Headers(request.headers);
    // Where they roughly are (Cloudflare knows), to find someone nearby. Never told to anyone.
    headers.set('x-lat', String(request.cf?.latitude ?? ''));
    headers.set('x-lon', String(request.cf?.longitude ?? ''));
    headers.set('x-ip', request.headers.get('CF-Connecting-IP') ?? 'local');
    return env.HUB.get(env.HUB.idFromName('hub')).fetch(new Request(request, { headers }));
  },
} satisfies ExportedHandler<Env>;
