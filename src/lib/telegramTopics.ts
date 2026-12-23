export function getSalesThreadId(name?: string | null): number | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase().replace(/\s+/g, ' ');

  if (key.includes('poung')) return 33;
  if (key.includes('nida')) return 34;
  if (key.includes('chanda')) return 32;
  if (key.includes('bormey') || key.includes('borrmey')) return 31;
  if (key.includes('dana')) return 30;
  if (key.includes('rabee')) return 29;
  if (key.includes('limy')) return 28;
  if (key.includes('riya')) return 27;
  if (key.includes('sreykeo')) return 26;

  return undefined;
}