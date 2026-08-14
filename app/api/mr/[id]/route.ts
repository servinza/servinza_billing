import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { notifyRegistryUpdate } from "@/lib/socket";
import { findDuplicate } from "@/lib/registry";
import { formatError, normalize } from "@/lib/numberRules";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;


export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;
    const [record] = await sql`SELECT * FROM mr_records WHERE id = ${id}`;
    if (!record) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const particulars = await sql`
      SELECT * FROM mr_particulars WHERE mr_id = ${id} ORDER BY sr_no ASC
    `;
    const competitors = await sql`
      SELECT * FROM competitor_quotes WHERE mr_id = ${id} ORDER BY slot ASC
    `;
    const competitorIds = competitors.map((c: any) => c.id);
    const items = competitorIds.length
      ? await sql`SELECT * FROM competitor_items WHERE competitor_id = ANY(${competitorIds})`
      : [];
    const competitorsWithItems = competitors.map((c: any) => ({
      ...c,
      items: items.filter((it: any) => it.competitor_id === c.id),
    }));
    return NextResponse.json({ record: { ...record, particulars, competitors: competitorsWithItems } });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;
    const numericId = Number(id);
    const body = await req.json();

    const [existing] = await sql`SELECT company FROM mr_records WHERE id = ${id}`;
    const recordCompany: string | null = existing?.company || null;

    // --- Security gate: run BEFORE anything is written ---------------
    // 1) PR No / PO No must be at least 6 digits (MR No is already
    //    enforced at creation time and isn't editable here). Invoice No /
    //    Quotation No / Comparative Quote Nos have no minimum length.
    for (const [field, label] of [
      ["pr_no", "PR No"],
      ["po_no", "PO No"],
    ] as const) {
      if (body[field] !== undefined && body[field]) {
        const fmtErr = formatError(field, String(body[field]));
        if (fmtErr) {
          return NextResponse.json({ error: `${label}: ${fmtErr}` }, { status: 400 });
        }
      }
    }

    // 2) Each of PR No / PO No / Invoice No / Quotation No must not already
    //    be used (that same field) on another record. Fields are NOT
    //    checked against each other — e.g. PO No equal to Invoice No is OK.
    const candidates: Record<string, string> = {};
    if (body.pr_no) candidates.pr_no = String(body.pr_no);
    if (body.po_no) candidates.po_no = String(body.po_no);
    if (body.invoice_no) candidates.invoice_no = String(body.invoice_no);
    if (body.quotation_no) candidates.quotation_no = String(body.quotation_no);
    if (Object.keys(candidates).length) {
      const dupErr = await findDuplicate(candidates as any, numericId, recordCompany);
      if (dupErr) {
        return NextResponse.json({ error: dupErr }, { status: 409 });
      }
    }

    // 3) Comparative Quotation No II / III — each must not already be used
    //    (that same slot) on another record. II and III are NOT checked
    //    against each other.
    if (Array.isArray(body.competitors)) {
      const quoteNos = body.competitors
        .filter((c: any) => c.quote_no && String(c.quote_no).trim())
        .map((c: any) => ({ slot: c.slot, value: normalize(String(c.quote_no)) }));
      if (quoteNos.length) {
        const quoteCandidates: Record<string, string> = {};
        for (const q of quoteNos) {
          quoteCandidates[q.slot === 3 ? "competitor3_quote_no" : "competitor2_quote_no"] = q.value;
        }
        const dupErr = await findDuplicate(quoteCandidates as any, numericId, recordCompany);
        if (dupErr) {
          return NextResponse.json({ error: dupErr }, { status: 409 });
        }
      }
    }
    // -------------------------------------------------------------------

    // Explicit per-field updates (dynamic column names aren't safe with the
    // tagged-template query builder, so each possible field is spelled out).
    if (body.pr_no !== undefined)
      await sql`UPDATE mr_records SET pr_no = ${body.pr_no}, updated_at = now() WHERE id = ${id}`;
    if (body.po_no !== undefined)
      await sql`UPDATE mr_records SET po_no = ${body.po_no}, updated_at = now() WHERE id = ${id}`;
    if (body.mr_date !== undefined)
      await sql`UPDATE mr_records SET mr_date = ${body.mr_date}, updated_at = now() WHERE id = ${id}`;
    if (body.po_date !== undefined)
      await sql`UPDATE mr_records SET po_date = ${body.po_date}, updated_at = now() WHERE id = ${id}`;
    if (body.satisfactory_date !== undefined)
      await sql`UPDATE mr_records SET satisfactory_date = ${body.satisfactory_date}, updated_at = now() WHERE id = ${id}`;
    if (body.invoice_no !== undefined)
      await sql`UPDATE mr_records SET invoice_no = ${body.invoice_no}, updated_at = now() WHERE id = ${id}`;
    if (body.invoice_date !== undefined)
      await sql`UPDATE mr_records SET invoice_date = ${body.invoice_date}, updated_at = now() WHERE id = ${id}`;
    if (body.quotation_no !== undefined)
      await sql`UPDATE mr_records SET quotation_no = ${body.quotation_no}, updated_at = now() WHERE id = ${id}`;
    if (body.status !== undefined)
      await sql`UPDATE mr_records SET status = ${body.status}, updated_at = now() WHERE id = ${id}`;
    if (body.header_description !== undefined)
      await sql`UPDATE mr_records SET header_description = ${body.header_description}, updated_at = now() WHERE id = ${id}`;
    if (body.ref_no !== undefined)
      await sql`UPDATE mr_records SET ref_no = ${body.ref_no}, updated_at = now() WHERE id = ${id}`;
    if (body.location !== undefined)
      await sql`UPDATE mr_records SET location = ${body.location}, updated_at = now() WHERE id = ${id}`;

    // Update particulars — supports edits, NEW rows (no id yet) being
    // inserted, and rows that existed before but are missing from this
    // payload being deleted (the user removed them in the edit UI).
    if (Array.isArray(body.particulars)) {
      const existingRows = await sql`SELECT id FROM mr_particulars WHERE mr_id = ${id}`;
      const keepIds = new Set(
        body.particulars.filter((p: any) => p.id).map((p: any) => Number(p.id))
      );
      const toDelete = existingRows
        .map((r: any) => r.id)
        .filter((rid: number) => !keepIds.has(rid));
      if (toDelete.length) {
        await sql`DELETE FROM mr_particulars WHERE id = ANY(${toDelete})`;
      }

      let srNo = 1;
      for (const p of body.particulars) {
        const qty = Number(p.qty) || 0;
        const rate = Number(p.rate) || 0;
        if (p.id) {
          await sql`
            UPDATE mr_particulars
            SET description = ${p.description}, unit = ${p.unit}, qty = ${qty}, rate = ${rate}, sr_no = ${srNo}
            WHERE id = ${p.id}
          `;
        } else if (p.description && String(p.description).trim()) {
          await sql`
            INSERT INTO mr_particulars (mr_id, sr_no, description, unit, qty, rate)
            VALUES (${id}, ${srNo}, ${p.description}, ${p.unit || "Each."}, ${qty}, ${rate})
          `;
        }
        srNo++;
      }

      // Keep particular_mode in sync — 1 particular = 'single' (its own
      // description is used as the heading everywhere), 2+ = 'multiple'
      // (needs the separate combined header_description).
      const finalCount = body.particulars.filter(
        (p: any) => p.id || (p.description && String(p.description).trim())
      ).length;
      if (finalCount > 0) {
        await sql`
          UPDATE mr_records SET particular_mode = ${finalCount > 1 ? "multiple" : "single"}
          WHERE id = ${id}
        `;
      }

      const totals = await sql`
        SELECT COALESCE(SUM(amount),0) AS total FROM mr_particulars WHERE mr_id = ${id}
      `;
      await sql`UPDATE mr_records SET total_amount = ${totals[0].total} WHERE id = ${id}`;
    }

    // Replace competitor quotes if provided
    if (Array.isArray(body.competitors)) {
      await sql`DELETE FROM competitor_quotes WHERE mr_id = ${id}`;
      for (const c of body.competitors) {
        if (c.vendor_name) {
          // When per-particular rates are supplied (multiple-description MRs),
          // the competitor's total is the sum of qty*rate across items — the
          // manually typed lump-sum amount is only used for single-particular MRs.
          const items = Array.isArray(c.items) ? c.items.filter((it: any) => it.particular_id) : [];
          let amount = Number(c.amount) || 0;
          if (items.length) {
            const particularQtys = await sql`
              SELECT id, qty FROM mr_particulars WHERE mr_id = ${id}
            `;
            const qtyById: Record<number, number> = {};
            for (const p of particularQtys) qtyById[p.id] = Number(p.qty);
            amount = items.reduce(
              (sum: number, it: any) => sum + (qtyById[it.particular_id] || 0) * (Number(it.rate) || 0),
              0
            );
          }

          const [competitor] = await sql`
            INSERT INTO competitor_quotes (mr_id, vendor_name, quote_no, amount, slot)
            VALUES (${id}, ${c.vendor_name}, ${c.quote_no || null}, ${amount}, ${c.slot || 2})
            RETURNING id
          `;

          for (const it of items) {
            await sql`
              INSERT INTO competitor_items (competitor_id, particular_id, rate)
              VALUES (${competitor.id}, ${it.particular_id}, ${Number(it.rate) || 0})
            `;
          }
        }
      }
    }

    const [record] = await sql`SELECT * FROM mr_records WHERE id = ${id}`;
    await notifyRegistryUpdate();
    return NextResponse.json({ record });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await sql`DELETE FROM mr_records WHERE id = ${params.id}`;
    await notifyRegistryUpdate();
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
