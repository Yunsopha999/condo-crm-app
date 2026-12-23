export const SALES_TOPIC_MAP: Record<string, number> = {
  'poung l tower': 33,
  'poung ltower': 33,
  'nida l tower': 34,
  'chanda l tower': 32,
  'bormey l tower': 31,
  'dana l tower': 30,
  'rabee l tower': 29,
  'limy l tower': 28,
  'riya l tower': 27,
  'lim sreykeo l tower': 26,
};

export function getSalesThreadId(name?: string | null): number | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return SALES_TOPIC_MAP[key];
}