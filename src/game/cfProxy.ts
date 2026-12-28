const PROXY_MAP: Array<{ from: string; toPath: string }> = [
  { from: 'https://identitytoolkit.googleapis.com/', toPath: '/__fb/id/' },
  { from: 'https://securetoken.googleapis.com/', toPath: '/__fb/st/' },
  { from: 'https://firestore.googleapis.com/', toPath: '/__fb/fs/' },
  {
    from: 'https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/',
    toPath: '/__fb/rtdb/',
  },
  {
    from: 'wss://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/',
    toPath: '/__fb/rtdb/',
  },
  {
    from: 'ws://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/',
    toPath: '/__fb/rtdb/',
  },
  { from: 'https://atashekoshtar.firebaseapp.com/__/auth/', toPath: '/__fb/auth/' },
];

const RTDB_SHARD_RE =
  /^(https?|wss?):\/\/([a-z0-9-]+\.(?:europe-west1\.firebasedatabase\.app|firebaseio\.com))(\/.*)?$/i;

export function rewriteFirebaseUrl(url: string, origin: string, wsOrigin?: string): string {
  const baseWs =
    wsOrigin ?? origin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
  for (const rule of PROXY_MAP) {
    if (url.startsWith(rule.from)) {
      const rest = url.slice(rule.from.length);
      if (rule.from.startsWith('wss://') || rule.from.startsWith('ws://')) {
        return `${baseWs}${rule.toPath}${rest}`;
      }
      return `${origin}${rule.toPath}${rest}`;
    }
  }
  const shardMatch = RTDB_SHARD_RE.exec(url);
  if (shardMatch) {
    const [, proto, host, rest = '/'] = shardMatch;
    const targetBase = proto.toLowerCase().startsWith('ws') ? baseWs : origin;
    return `${targetBase}/__fb/rtdb-s/${host}${rest}`;
  }
  return url;
}

let proxyActive = false;
let hooksInstalled = false;
let probePromise: Promise<boolean> | null = null;

export function isCloudflareProxyActive(): boolean {
  return proxyActive;
}

function shouldProbeProxy(): boolean {
  if (typeof window === 'undefined' || typeof location === 'undefined') return false;
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return false;
  const host = location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
    return false;
  }
  return true;
}

function installProxyHooks(): void {
  if (hooksInstalled || typeof window === 'undefined') return;
  hooksInstalled = true;

  const origin = window.location.origin;
  const wsOrigin = origin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');

  // 1. Intercept fetch()
  const origFetch = window.fetch.bind(window);
  window.fetch = function patchedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    if (typeof input === 'string') {
      return origFetch(rewriteFirebaseUrl(input, origin, wsOrigin), init);
    }
    if (input instanceof URL) {
      return origFetch(rewriteFirebaseUrl(input.toString(), origin, wsOrigin), init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      const rewritten = rewriteFirebaseUrl(input.url, origin, wsOrigin);
      if (rewritten !== input.url) {
        return origFetch(new Request(rewritten, input), init);
      }
    }
    return origFetch(input, init);
  };

  // 2. Intercept XMLHttpRequest.open (Firestore WebChannel)
  if (typeof XMLHttpRequest !== 'undefined') {
    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function patchedOpen(
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ) {
      const rawUrl = typeof url === 'string' ? url : url.toString();
      const rewritten = rewriteFirebaseUrl(rawUrl, origin, wsOrigin);
      return origOpen.call(
        this,
        method,
        rewritten,
        async ?? true,
        username ?? undefined,
        password ?? undefined,
      );
    };
  }

  // 3. Intercept WebSocket (Firebase RTDB real-time transport)
  if (typeof WebSocket !== 'undefined') {
    const OrigWebSocket = window.WebSocket;
    const PatchedWebSocket = function (url: string | URL, protocols?: string | string[]) {
      const rawUrl = typeof url === 'string' ? url : url.toString();
      const rewritten = rewriteFirebaseUrl(rawUrl, origin, wsOrigin);
      return protocols !== undefined
        ? new OrigWebSocket(rewritten, protocols)
        : new OrigWebSocket(rewritten);
    } as unknown as typeof WebSocket;
    PatchedWebSocket.prototype = OrigWebSocket.prototype;
    Object.assign(PatchedWebSocket, {
      CONNECTING: OrigWebSocket.CONNECTING,
      OPEN: OrigWebSocket.OPEN,
      CLOSING: OrigWebSocket.CLOSING,
      CLOSED: OrigWebSocket.CLOSED,
    });
    window.WebSocket = PatchedWebSocket;
  }

  // 4. Intercept JSONP <script>.src (Firebase RTDB .lp fallback)
  if (typeof HTMLScriptElement !== 'undefined') {
    const desc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
    if (desc && desc.set && desc.get) {
      Object.defineProperty(HTMLScriptElement.prototype, 'src', {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          return desc.get!.call(this);
        },
        set(val: string) {
          const rewritten = typeof val === 'string' ? rewriteFirebaseUrl(val, origin, wsOrigin) : val;
          desc.set!.call(this, rewritten);
        },
      });
    }
  }
}

export async function ensureCloudflareProxyReady(): Promise<boolean> {
  if (proxyActive) return true;
  if (!shouldProbeProxy()) return false;
  if (probePromise) return probePromise;

  probePromise = (async () => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      typeof window !== 'undefined' && ctrl
        ? window.setTimeout(() => ctrl.abort(), 1600)
        : null;
    try {
      const res = await fetch('/__fb/ping', {
        method: 'GET',
        cache: 'no-store',
        signal: ctrl?.signal,
      });
      if (res.ok && res.headers.get('x-fb-proxy') === '1') {
        proxyActive = true;
        installProxyHooks();
        return true;
      }
    } catch {
      // Not behind Cloudflare Pages edge worker (e.g. local/preview)
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
    return false;
  })();

  return probePromise;
}
