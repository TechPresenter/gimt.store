/** Id for something new in the document: small letters, numbers and hyphens. */
export const newId = (prefix = 'item'): string => `${prefix}-${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;
