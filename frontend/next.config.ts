import type { NextConfig } from 'next';
import { contentPolicy } from './src/lib/csp';
import { IMAGE_WIDTHS } from './src/lib/media-widths';

const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:8095';
const isHttps = process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://') ?? false;

/** `ancestors`: which pages may show this one in a frame. */
const securityHeaders = (ancestors: "'none'" | "'self'") => [
  { key: 'Content-Security-Policy', value: contentPolicy(ancestors) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: ancestors === "'self'" ? 'SAMEORIGIN' : 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://sdk.cashfree.com")' },
  // Without includeSubDomains: mail or a test site under this domain may have no certificate.
  ...(isHttps ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
];

const config: NextConfig = {
  output: 'standalone',
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Next writes the types folder of its distDir into the tsconfig it uses; keep that out of the main file.
  typescript: { tsconfigPath: process.env.NEXT_DIST_DIR ? 'tsconfig.alt.json' : 'tsconfig.json' },
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  agentRules: false,
  // Site audits and mail tests of the admin panel may take longer than the 30 seconds a rewrite waits by default.
  experimental: {
    agentUpgrade: false,
    proxyTimeout: 120_000,
    // Rewrites cut a longer body off without a word. E-books may have 100 MB, see post_max_size in docs/DEPLOYMENT.md.
    proxyClientMaxBodySize: '112mb',
    // Writing this cache keeps a slow disk busier than it saves; it also crashed the dev server.
    turbopackFileSystemCacheForDev: false,
  },
  poweredByHeader: false,
  // The first visitor after a quiet time gets a page drawn anew instead of an old one with old prices.
  expireTime: 360,
  reactStrictMode: true,
  // Only for the widths PHP is asked for: Next itself resizes nothing, see MediaImage.
  images: { deviceSizes: [640, 960, 1280, 1920], imageSizes: IMAGE_WIDTHS.filter((w) => w < 640), localPatterns: [] },
  rewrites: async () => [
    { source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` },
    { source: '/media/:path*', destination: `${apiOrigin}/media/:path*` },
    { source: '/feeds/:path*', destination: `${apiOrigin}/feeds/:path*` },
    { source: '/favicon.ico', destination: '/images/brand/favicon.ico' },
    { source: '/:key([A-Za-z0-9-]{8,128}).txt', destination: '/indexnow/:key' },
  ],
  headers: async () => [
    // PHP sends its own headers for /api, /media and /feeds; a CSP there would break the built-in PDF viewer.
    { source: '/((?!api/v1/|media/|feeds/|studio-preview).*)', headers: securityHeaders("'none'") },
    // The visual editor shows this page in a frame.
    { source: '/studio-preview', headers: securityHeaders("'self'") },
    { source: '/:folder(images|fonts)/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }] },
  ],
};

export default config;
