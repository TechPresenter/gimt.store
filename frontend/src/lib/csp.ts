const isDev = process.env.NODE_ENV === 'development';
const isHttps = process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://') ?? false;

const cashfree = 'https://sdk.cashfree.com https://*.cashfree.com';
const POLICY = {
  'default-src': "'self'",
  // Pages are statically cached, so per-request nonces are not possible: inline scripts from Next need 'unsafe-inline'.
  'script-src': `'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ''}${cashfree} https://www.googletagmanager.com https://*.google-analytics.com https://connect.facebook.net https://*.clarity.ms`,
  'style-src': "'self' 'unsafe-inline'",
  'img-src': `'self' data: blob: ${cashfree} https://www.googletagmanager.com https://*.google-analytics.com https://www.google.com https://www.google.co.in https://www.facebook.com https://*.clarity.ms https://c.bing.com https://i.ytimg.com`,
  'font-src': "'self' data:",
  'connect-src': `'self' ${isDev ? 'ws: ' : ''}${cashfree} https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://stats.g.doubleclick.net https://www.google.com https://www.facebook.com https://connect.facebook.net https://*.clarity.ms https://c.bing.com`,
  'frame-src': `'self' ${cashfree} https://www.googletagmanager.com https://www.facebook.com https://www.youtube-nocookie.com https://player.vimeo.com`,
  'worker-src': "'self' blob:",
  'form-action': `'self' ${cashfree}`,
  'object-src': "'none'",
  'base-uri': "'self'",
  ...(isHttps && { 'upgrade-insecure-requests': '' }),
};
/** What a service such as a chat window needs from its own hosts. */
const OPENED = ['script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'frame-src'];

/**
 * The content security policy of a page. next.config.ts sends it with every answer; the proxy replaces it on pages where a
 * custom script runs. `ancestors`: which pages may show this one in a frame. `hosts`: what the scripts of this page may talk to.
 */
export function contentPolicy(ancestors: "'none'" | "'self'", hosts: string[] = []): string {
  const extra = hosts.map((host) => ` ${host}`).join('');
  return Object.entries({ ...POLICY, 'frame-ancestors': ancestors })
    .map(([key, value]) => `${key} ${value}${OPENED.includes(key) ? extra : ''}`.trim())
    .join('; ');
}
