"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PencilLine } from "lucide-react";
import { logBuildChanges } from "@/lib/actions";
import { money } from "@/lib/format";
import { Button } from "./ui";
import { run } from "./toast";

/** Build BOM edits save automatically; this collects the reason for them into the change log. */
export function PendingBuildChanges({
  projectId,
  changes,
  canLog,
}: {
  projectId: string;
  changes: { label: string; change: string; delta: number }[];
  canLog: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!changes.length) return null;
  const total = changes.reduce((s, c) => s + c.delta, 0);

  const submit = async () => {
    setBusy(true);
    const r = await run(logBuildChanges(projectId, reason), "Change recorded in the change log");
    setBusy(false);
    if (r.ok) {
      setReason("");
      router.refresh();
    }
  };

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <PencilLine className="size-4" />
          {changes.length} unrecorded build change{changes.length > 1 ? "s" : ""} ({total >= 0 ? "+" : ""}
          {money(total)})
        </h2>
        <span className="text-xs text-amber-800">Saved — add a reason before sending the build for review.</span>
      </div>
      <ul className="mt-2 space-y-0.5 text-xs text-amber-950">
        {changes.map((c, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="truncate">
              <span className="capitalize text-amber-700">{c.change.split(" ")[0]}</span> {c.label}
            </span>
            <span className="shrink-0 tabular">{money(c.delta)}</span>
          </li>
        ))}
      </ul>
      {canLog && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            className="field flex-1 bg-white"
            placeholder="Reason, e.g. Customer asked for a reset pushbutton on the door"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && reason.trim().length >= 3 && submit()}
          />
          <Button variant="primary" disabled={busy || reason.trim().length < 3} onClick={submit}>
            Record in change log
          </Button>
        </div>
      )}
    </section>
  );
}
