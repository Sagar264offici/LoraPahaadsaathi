const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env.EXPO_PUBLIC_USB_DEMO_MODE === '1' && req.url === '/__pahaadsaathi_usb/telemetry') {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.writeHead(405).end();
      return;
    }
    void fetch('http://127.0.0.1:8787/telemetry', { signal: AbortSignal.timeout(2000) })
      .then(async (upstream) => {
        const body = await upstream.text();
        res.writeHead(upstream.status).end(body);
      })
      .catch(() => res.writeHead(503).end(JSON.stringify({ error: 'USB reader unavailable' })));
    return;
  }
  return middleware(req, res, next);
};

module.exports = config;
