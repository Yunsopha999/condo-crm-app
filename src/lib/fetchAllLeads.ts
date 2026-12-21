import { SupabaseClient } from '@supabase/supabase-js';

export async function fetchAllLeads(supabase: SupabaseClient) {
  const PAGE_SIZE = 1000;

  const { count, error: countError } = await supabase
    .from('leads')
    .select('*', { count: 'exact', head: true });

  if (countError || !count) return [];

  const totalPages = Math.ceil(count / PAGE_SIZE);
  const allLeads: any[] = [];

  const BATCH_PAGES = 6;
  for (let p = 0; p < totalPages; p += BATCH_PAGES) {
    const promises = [];
    for (let i = 0; i < BATCH_PAGES && p + i < totalPages; i++) {
      const from = (p + i) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      promises.push(
        supabase
          .from('leads')
          .select('id, name, phone, project, source, status, assigned_to, created_at')
          .order('created_at', { ascending: false })
          .range(from, to)
      );
    }

    const results = await Promise.all(promises);
    for (const res of results) {
      if (res.data) allLeads.push(...res.data);
    }
  }

  return allLeads;
}
