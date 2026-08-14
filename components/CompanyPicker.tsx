"use client";

import { COMPANY_LIST } from "@/lib/companies";
import { setActiveCompany } from "@/lib/activeCompany";

export default function CompanyPicker({
  onPick,
  title = "Which company would you like to open?",
}: {
  onPick: (key: string) => void;
  title?: string;
}) {
  return (
    <div className="min-h-screen bg-parchment flex items-center justify-center px-4">
      <div className="w-full max-w-2xl">
        <p className="label-eyebrow text-center mb-1">Servinza Billing</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink text-center mb-8">
          {title}
        </h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {COMPANY_LIST.map((c) => (
            <button
              key={c.key}
              onClick={() => {
                setActiveCompany(c.key);
                onPick(c.key);
              }}
              className="card p-6 text-left hover:shadow-md transition-shadow border-t-4"
              style={{ borderTopColor: c.accent }}
            >
              <p className="label-eyebrow mb-1">{c.tagline}</p>
              <p
                className="text-xl font-bold"
                style={{ color: c.accent, fontFamily: c.fontDisplay }}
              >
                {c.name}
              </p>
              <p className="text-slate text-xs mt-2">Click to open the dashboard →</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
