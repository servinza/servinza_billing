import { sql } from "@/lib/db";
import { MRRecord } from "@/lib/types";

export async function getFullMR(id: string): Promise<MRRecord | null> {
  const [record] = await sql`SELECT * FROM mr_records WHERE id = ${id}`;
  if (!record) return null;
  const particulars = await sql`
    SELECT * FROM mr_particulars WHERE mr_id = ${id} ORDER BY sr_no ASC
  `;
  const competitors = await sql`
    SELECT * FROM competitor_quotes WHERE mr_id = ${id} ORDER BY slot ASC
  `;
  const competitorIds = competitors.map((c: any) => c.id);
  const items = competitorIds.length
    ? await sql`
        SELECT * FROM competitor_items WHERE competitor_id = ANY(${competitorIds})
      `
    : [];
  const competitorsWithItems = competitors.map((c: any) => ({
    ...c,
    items: items.filter((it: any) => it.competitor_id === c.id),
  }));
  return { ...(record as any), particulars, competitors: competitorsWithItems } as MRRecord;
}
