const FB_PROXY_ROUTES = [
  { prefix: '/__fb/id/', target: 'https://identitytoolkit.googleapis.com/' },
  { prefix: '/__fb/st/', target: 'https://securetoken.googleapis.com/' },
  { prefix: '/__fb/fs/', target: 'https://firestore.googleapis.com/' },
  { prefix: '/__fb/rtdb/', target: 'https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/' },
  { prefix: '/__fb/auth/', target: 'https://atashekoshtar.firebaseapp.com/__/auth/' },
];

function buildUpstreamHeaders(incoming, targetUrl) {
  const headers = new Headers();
  const skip = new Set([
    'host',
    'cf-connecting-ip',
    'cf-ipcountry',
    'cf-ray',
    'cf-visitor',
    'cf-worker',
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-proto',
    'x-real-ip',
    'connection',
    'keep-alive',
    'transfer-encoding',
  ]);
  const isWs = (incoming.get('upgrade') || '').toLowerCase() === 'websocket';
  for (const [k, v] of incoming.entries()) {
    const lower = k.toLowerCase();
    if (skip.has(lower)) continue;
    if (lower === 'origin' || lower === 'referer') {
      continue;
    }
    headers.set(k, v);
  }
  if (isWs) {
    headers.set('Connection', 'Upgrade');
    headers.set('Upgrade', 'websocket');
  }
  // Present the deployed origin cleanly if Firebase API key checks HTTP Referer
  const incomingOrigin = incoming.get('origin');
  const incomingReferer = incoming.get('referer');
  if (incomingReferer) headers.set('Referer', incomingReferer);
  if (incomingOrigin) headers.set('Origin', incomingOrigin);
  headers.set('Host', targetUrl.host);
  return headers;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/__fb/ping') {
      return new Response(
        JSON.stringify({ ok: true, edge: 'cf-pages', ts: Date.now() }),
        {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store, no-cache, must-revalidate',
            'x-fb-proxy': '1',
          },
        },
      );
    }

    const rtdbShardPrefix = '/__fb/rtdb-s/';
    if (url.pathname.startsWith(rtdbShardPrefix)) {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-origin': request.headers.get('origin') || '*',
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
            'access-control-allow-headers':
              request.headers.get('access-control-request-headers') ||
              'Content-Type, Authorization, X-Goog-Api-Client, X-Firebase-Client',
            'access-control-max-age': '86400',
          },
        });
      }
      const after = url.pathname.slice(rtdbShardPrefix.length);
      const slashIdx = after.indexOf('/');
      const host = slashIdx === -1 ? after : after.slice(0, slashIdx);
      const restPath = slashIdx === -1 ? '' : after.slice(slashIdx + 1);
      if (
        !/^[a-z0-9-]+\.(?:europe-west1\.firebasedatabase\.app|firebaseio\.com)$/i.test(host)
      ) {
        return new Response('Forbidden host', { status: 403 });
      }
      const upstreamUrl = new URL(`https://${host}/${restPath}${url.search}`);
      const isWebSocket = (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';
      if (isWebSocket) {
        const wsHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
        return fetch(new Request(upstreamUrl.toString(), { method: request.method, headers: wsHeaders }));
      }
      const upstreamHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const upstreamRes = await fetch(
        new Request(upstreamUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'follow',
        }),
      );
      const resHeaders = new Headers(upstreamRes.headers);
      resHeaders.set('cache-control', 'no-store');
      resHeaders.delete('content-encoding');
      resHeaders.delete('content-length');
      const body = upstreamRes.status === 204 || upstreamRes.status === 304 ? null : upstreamRes.body;
      return new Response(body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: resHeaders,
      });
    }

    for (const route of FB_PROXY_ROUTES) {
      if (url.pathname.startsWith(route.prefix)) {
        if (request.method === 'OPTIONS') {
          return new Response(null, {
            status: 204,
            headers: {
              'access-control-allow-origin': request.headers.get('origin') || '*',
              'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
              'access-control-allow-headers':
                request.headers.get('access-control-request-headers') ||
                'Content-Type, Authorization, X-Goog-Api-Client, X-Firebase-Client, X-Firebase-AppCheck, X-Goog-Request-Params',
              'access-control-max-age': '86400',
            },
          });
        }

        const restPath = url.pathname.slice(route.prefix.length);
        const upstreamUrl = new URL(route.target + restPath + url.search);
        const isWebSocket = (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';

        if (isWebSocket) {
          const wsHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
          const wsReq = new Request(upstreamUrl.toString(), {
            method: request.method,
            headers: wsHeaders,
          });
          return fetch(wsReq);
        }

        const upstreamHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
        const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
        const upstreamReq = new Request(upstreamUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'follow',
        });

        const upstreamRes = await fetch(upstreamReq);
        const resHeaders = new Headers(upstreamRes.headers);
        resHeaders.set('cache-control', 'no-store');
        resHeaders.delete('content-encoding');
        resHeaders.delete('content-length');
        const body = upstreamRes.status === 204 || upstreamRes.status === 304 ? null : upstreamRes.body;
        return new Response(body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers: resHeaders,
        });
      }
    }

    const assetRes = await env.ASSETS.fetch(request);

    // Never return SPA index.html (text/html) for missing JS/CSS/MJS chunks after deploys!
    if (
      url.pathname.startsWith('/assets/') &&
      /\.(js|mjs|css|map|wasm)$/i.test(url.pathname)
    ) {
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (assetRes.status === 404 || ct.includes('text/html')) {
        return new Response('Chunk not found', {
          status: 404,
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
    }

    return assetRes;
  },
};
