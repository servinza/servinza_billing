import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;


export async function GET(req: NextRequest) {
  try {
    const company = req.nextUrl.searchParams.get("company");
    const byStatus = await sql`
      SELECT status, COUNT(*)::int AS count, COALESCE(SUM(total_amount),0) AS amount
      FROM mr_records
      WHERE (${company}::text IS NULL OR company = ${company})
      GROUP BY status
    `;
    const totals = await sql`
      SELECT
        COUNT(*)::int AS total_mrs,
        COALESCE(SUM(total_amount),0) AS total_amount,
        COALESCE(SUM(total_amount) FILTER (WHERE status = 'paid'),0) AS paid_amount,
        COALESCE(SUM(total_amount) FILTER (WHERE status != 'paid'),0) AS pending_amount,
        COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_count,
        COUNT(*) FILTER (WHERE status != 'paid')::int AS pending_count
      FROM mr_records
      WHERE (${company}::text IS NULL OR company = ${company})
    `;
    const monthly = await sql`
      SELECT to_char(mr_date, 'Mon YYYY') AS month, COUNT(*)::int AS count,
             COALESCE(SUM(total_amount),0) AS amount
      FROM mr_records
      WHERE mr_date IS NOT NULL AND (${company}::text IS NULL OR company = ${company})
      GROUP BY to_char(mr_date, 'Mon YYYY'), date_trunc('month', mr_date)
      ORDER BY date_trunc('month', mr_date) DESC
      LIMIT 6
    `;
    return NextResponse.json({ byStatus, totals: totals[0], monthly });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
