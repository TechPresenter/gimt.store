type Part = string | false | null | undefined;

export const cn = (...parts: Part[]) => parts.filter(Boolean).join(' ');
