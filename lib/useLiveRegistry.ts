"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import {
  FIELD_LABELS,
  NumberFieldKey,
  COMPANY_SCOPED_FIELDS,
  formatError,
  normalize,
} from "@/lib/numberRules";

interface RegistryEntry {
  value: string;
  field: NumberFieldKey;
  mrId: number;
  company: string | null;
}

let sharedSocket: Socket | null = null;
function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io({ path: "/api/socket.io" });
  }
  return sharedSocket;
}

/**
 * Live, real-time registry of every MR No / PR No / PO No / Invoice No /
 * Quotation No / Comparative Quote No currently in the database. Synced
 * once over HTTP on mount, then kept fresh over socket.io as other users
 * save records — so `checkNumber()` below never touches the network and
 * reports duplicates in milliseconds while the user is still typing.
 *
 * `currentMrId` — pass the MR being edited so its OWN already-saved values
 * aren't flagged as clashing with themselves.
 * `companyKey` — the company the record being edited/created belongs to.
 * Invoice No / Quotation No / both Comparative Quote Nos are each
 * company's own numbering series, so a match is only a real clash when it
 * belongs to the SAME company. MR No / PR No / PO No are still checked
 * against every record regardless of company.
 */
export function useLiveRegistry(currentMrId: number | null, companyKey?: string | null) {
  const [entries, setEntries] = useState<RegistryEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mrIdRef = useRef(currentMrId);
  mrIdRef.current = currentMrId;
  const companyKeyRef = useRef(companyKey);
  companyKeyRef.current = companyKey;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/registry", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.entries)) setEntries(d.entries);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    const socket = getSocket();
    const onUpdate = (fresh: RegistryEntry[]) => setEntries(fresh);
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on("registry:update", onUpdate);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    if (socket.connected) setConnected(true);

    return () => {
      cancelled = true;
      socket.off("registry:update", onUpdate);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  /**
   * Checks one field's value instantly, in-memory:
   *  1. Format — MR No / PO No must be kam az kam 6 digits, PR No kam az kam 5.
   *     (Invoice No, Quotation No, Comparative Quote Nos have no minimum.)
   *  2. Already-exists — same field, same value already saved on another
   *     record. Fields are NOT checked against each other (e.g. MR No
   *     equal to a PO No is fine).
   */
  const checkNumber = useCallback(
    (
      field: NumberFieldKey,
      rawValue: string,
      _siblingValues: Partial<Record<NumberFieldKey, string>> = {}
    ): string | null => {
      const value = (rawValue || "").trim();
      if (!value) return null;

      const fmtErr = formatError(field, value);
      if (fmtErr) return fmtErr;

      const norm = normalize(value);
      const scoped = (COMPANY_SCOPED_FIELDS || []).includes(field);

      for (const entry of entries) {
        if (entry.field !== field) continue;
        if (entry.value !== norm) continue;
        if (currentMrId != null && entry.mrId === currentMrId) continue;
        if (scoped && companyKeyRef.current && entry.company !== companyKeyRef.current) continue;
        return `${FIELD_LABELS[field]} "${value}" already exists — cannot be reused.`;
      }

      return null;
    },
    [entries, currentMrId]
  );

  return { checkNumber, connected, loaded, entries };
}
