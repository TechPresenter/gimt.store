/** 22 letters and digits by chance: more possibilities than anybody could guess or meet twice. */
export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(22)), (byte) => (byte % 36).toString(36)).join('');
