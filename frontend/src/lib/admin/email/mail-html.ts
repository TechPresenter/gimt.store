import { cleanHtml } from '@/lib/admin/html';

/** What mails keep of a rich text: paragraphs, headings, lists, bold, italic and links. Tables and quotes become paragraphs. */
export const cleanMailHtml = (html: string): string =>
  cleanHtml(html)
    .replace(/<img [^>]*>|<\/?(?:table|thead|tbody|tfoot|tr|blockquote)>|<hr>/g, '')
    .replace(/<(?:td|th|caption)[^>]*>/g, '<p>')
    .replace(/<\/(?:td|th|caption)>/g, '</p>');
