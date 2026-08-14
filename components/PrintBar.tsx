"use client";

import Link from "next/link";

export default function PrintBar({
  title,
  backHref,
}: {
  title: string;
  backHref: string;
}) {
  return (
    <div className="no-print sticky top-0 z-10 bg-ink/95 backdrop-blur text-parchment px-5 py-3 flex items-center justify-between shadow-md">
      <div className="flex items-center gap-3">
        <Link href={backHref} className="text-parchment/70 hover:text-parchment text-sm font-semibold">
          ← Back
        </Link>
        <span className="w-px h-4 bg-parchment/20" />
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <button
        onClick={() => window.print()}
        className="bg-brass text-ink font-bold text-sm px-4 py-1.5 rounded-md hover:brightness-110 transition"
      >
        🖨️ Print / Save as PDF
      </button>
    </div>
  );
}
