import type { DesignDoc, SiteDesign } from '@/types/design';
import doc from './default-doc.json';

/** The original design as a document, exported by the API (console design:export); the database is seeded with the same one. */
export const DEFAULT_DOC = doc as DesignDoc;

const { theme, header, footer, floating, popups, css, hi } = DEFAULT_DOC;
export const DEFAULT_SITE_DESIGN: SiteDesign = { theme, header, footer, floating, popups, css, hi };
