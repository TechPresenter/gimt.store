import type { SeoSearchDimension } from '@/types/seo';

/** Google names countries by three letters; these cover nearly all visitors of an Indian shop. */
const COUNTRIES: Record<string, string> = {
  ind: 'India', npl: 'Nepal', bgd: 'Bangladesh', lka: 'Sri Lanka', btn: 'Bhutan', pak: 'Pakistan', are: 'United Arab Emirates', sau: 'Saudi Arabia', qat: 'Qatar', kwt: 'Kuwait', omn: 'Oman', bhr: 'Bahrain', sgp: 'Singapore', mys: 'Malaysia',
  usa: 'United States', can: 'Canada', gbr: 'United Kingdom', aus: 'Australia', nzl: 'New Zealand', deu: 'Germany', fra: 'France', nld: 'Netherlands', irl: 'Ireland', zaf: 'South Africa', ken: 'Kenya', nga: 'Nigeria', phl: 'Philippines', idn: 'Indonesia', jpn: 'Japan', zzz: 'Unknown',
};
export const DEVICES: Record<string, string> = { MOBILE: 'Phone', DESKTOP: 'Computer', TABLET: 'Tablet' };

export function nameOf(dimension: SeoSearchDimension, key: string): string {
  if (dimension === 'country') return COUNTRIES[key] ?? key.toUpperCase();
  if (dimension === 'device') return DEVICES[key] ?? key;
  return key;
}
