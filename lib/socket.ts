import type { Server as IOServer } from "socket.io";
import { buildRegistry } from "@/lib/registry";

// server.js (custom Next server) creates the socket.io instance once and
// stores it on the Node global object. Since API routes run in the SAME
// process as server.js (not a separate worker), this is reachable from
// every route handler below.
declare global {
  // eslint-disable-next-line no-var
  var __dowIO: IOServer | undefined;
}

export function getIO(): IOServer | undefined {
  return global.__dowIO;
}

/**
 * Call this right after any successful INSERT/UPDATE that touches
 * MR No / PR No / PO No / Invoice No / Quotation No / Comparative Quote No.
 * Pushes the fresh, complete registry to every connected browser tab so
 * duplicate-checks there are instant (no per-keystroke server round trip)
 * and always reflect what's really in the database.
 */
export async function notifyRegistryUpdate(): Promise<void> {
  const io = getIO();
  if (!io) return; // socket.io not running (e.g. plain `next dev` without server.js)
  try {
    const entries = await buildRegistry();
    io.emit("registry:update", entries);
  } catch {
    // never let a broadcast failure break the actual save
  }
}
