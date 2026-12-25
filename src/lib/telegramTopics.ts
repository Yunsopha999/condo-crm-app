const SALES_THREAD_MAP: Record<string, number> = {
  sreykeo: 26,
  riya: 27,
  limy: 28,
  rabee: 29,
  dana: 30,
  bormey: 31,
  borrmey: 31, // ការពារករណីសរសេរ r ពីរ
  chanda: 32,
  poung: 33,
  nida: 34,
};

export function getSalesThreadId(name?: string | null): number | undefined {
  if (!name) return undefined;

  const key = name.trim().toLowerCase().replace(/\s+/g, ' ');

  for (const [salesKey, threadId] of Object.entries(SALES_THREAD_MAP)) {
    if (key.includes(salesKey)) {
      return threadId;
    }
  }

  return undefined;
}