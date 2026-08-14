import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { notifyRegistryUpdate } from "@/lib/socket";
import { findDuplicate } from "@/lib/registry";
import { formatError } from "@/lib/numberRules";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;


export async function GET(req: NextRequest) {
  try {
    const company = req.nextUrl.searchParams.get("company");
    const records = company
      ? await sql`SELECT * FROM mr_records WHERE company = ${company} ORDER BY created_at DESC`
      : await sql`SELECT * FROM mr_records ORDER BY created_at DESC`;
    return NextResponse.json({ records });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      mr_no, mr_date, ref_no, location, particular_mode,
      header_description, company, particulars,
    } = body;

    if (!mr_no || !mr_date || !particulars?.length) {
      return NextResponse.json(
        { error: "MR No, MR Date and at least one particular are required." },
        { status: 400 }
      );
    }

    // Security gate #1: MR No must be at least 6 digits.
    const fmtErr = formatError("mr_no", String(mr_no));
    if (fmtErr) {
      return NextResponse.json({ error: `MR No: ${fmtErr}` }, { status: 400 });
    }

    // Security gate #2: MR No can't already be used on another record.
    const dupErr = await findDuplicate({ mr_no: String(mr_no) }, null);
    if (dupErr) {
      return NextResponse.json({ error: dupErr }, { status: 409 });
    }

    const totalAmount = particulars.reduce(
      (sum: number, p: any) => sum + Number(p.qty || 0) * Number(p.rate || 0),
      0
    );

    const [record] = await sql`
      INSERT INTO mr_records
        (mr_no, mr_date, ref_no, location, particular_mode, header_description, company, status, total_amount)
      VALUES
        (${mr_no}, ${mr_date}, ${ref_no || null}, ${location || null},
         ${particular_mode || "single"}, ${header_description || null},
         ${company || "waqar"}, 'mr_received', ${totalAmount})
      RETURNING *
    `;

    for (let i = 0; i < particulars.length; i++) {
      const p = particulars[i];
      await sql`
        INSERT INTO mr_particulars (mr_id, sr_no, description, unit, qty, rate)
        VALUES (${record.id}, ${i + 1}, ${p.description}, ${p.unit || "Each."}, ${p.qty || 0}, ${p.rate || 0})
      `;
    }

    await notifyRegistryUpdate();

    return NextResponse.json({ record }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
