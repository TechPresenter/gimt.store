/** Mirrors backend/src/Support/HtmlSanitizer.php, so the editor shows what the server will keep. The server always checks again. */
const TAGS = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'a', 'img', 'blockquote', 'br', 'hr', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
const ALIASES: Record<string, string> = { h1: 'h2', h5: 'h4', h6: 'h4', b: 'strong', i: 'em' };
const DROPPED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'title', 'head', 'textarea', 'select', 'option', 'button', 'audio', 'video', 'canvas']);
const BLOCK = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,hr,section,article';
const VOID = new Set(['br', 'hr']);
const NEW_LINE = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr']);

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeAttribute = (text: string) => escapeText(text).replaceAll('"', '&quot;');

export const isAllowedLink = (url: string) => !/\\|^\/\/|[\u0000-\u0020]/.test(url) && /^(https?:\/\/|mailto:|\/|#|\?|[^:]*$)/i.test(url) && url !== '';
const isAllowedImage = (url: string) => !url.includes('..') && /^(https:\/\/|\/media\/|\/images\/)/i.test(url);

function element(node: Element): string {
  const own = node.localName;
  if (DROPPED.has(own)) return '';
  let tag = ALIASES[own] ?? own;
  // Browsers and Word put bold and italic into styles.
  if (tag === 'span' && node instanceof HTMLElement) tag = /^(bold|[6-9]00)$/.test(node.style.fontWeight) ? 'strong' : node.style.fontStyle === 'italic' ? 'em' : tag;
  if (tag === 'strong' && node instanceof HTMLElement && node.style.fontWeight === 'normal') tag = 'span';
  if (tag === 'div' && !node.querySelector(`:scope > :is(${BLOCK})`)) tag = 'p';
  if (VOID.has(tag)) return `<${tag}>`;
  if (tag === 'img') {
    const src = node.getAttribute('src') ?? '';
    return isAllowedImage(src) ? `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(node.getAttribute('alt') ?? '')}">` : '';
  }
  const content = children(node);
  if (!TAGS.has(tag)) return content;
  if (tag === 'a') {
    const href = node.getAttribute('href') ?? '';
    return isAllowedLink(href) ? `<a href="${escapeAttribute(href)}">${content}</a>` : content;
  }
  if (tag !== 'td' && tag !== 'th' && !content.replace(/<br>|&nbsp;|[\s\u00a0]/g, '')) return '';
  const spans = ['colspan', 'rowspan'].map((name) => (Number(node.getAttribute(name)) > 1 ? ` ${name}="${Number(node.getAttribute(name))}"` : '')).join('');
  return `<${tag}${spans}>${content}</${tag}>${NEW_LINE.has(tag) ? '\n' : ''}`;
}

const children = (parent: Node): string =>
  [...parent.childNodes].map((node) => (node.nodeType === Node.TEXT_NODE ? escapeText(node.textContent ?? '') : node instanceof Element ? element(node) : '')).join('');

/** Only the tags the store can show; everything else loses its tag or is dropped. */
export function cleanHtml(html: string): string {
  // Scripts in a DOMParser document never run and its pictures never load.
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  return children(body).trim();
}
