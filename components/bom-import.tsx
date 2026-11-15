"use client";

import { useEffect, useMemo, useState } from "react";
import { FileInput, Loader2, Search } from "lucide-react";
import type { BomLine } from "@/lib/types";
import { getBomSourceLines, listBomSources, type BomSource } from "@/lib/actions";
import { money, uid } from "@/lib/format";
import { Badge, Button, Modal, cx } from "./ui";

/** Copy the part lines of another quote or build BOM onto the end of this one. */
export function BomImportButton({
  projectId,
  mode,
  onImport,
}: {
  projectId?: string;
  mode: "quote" | "build";
  onImport: (lines: BomLine[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<BomSource[] | null>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<BomSource | null>(null);
  const [lines, setLines] = useState<BomLine[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open && !sources) listBomSources(projectId).then(setSources);
  }, [open, sources, projectId]);

  useEffect(() => {
    if (!sel) return;
    setLines(null);
    getBomSourceLines(sel.projectId, sel.kind, sel.rev).then((l) => {
      setLines(l);
      setPicked(new Set(l.map((x) => x.id)));
    });
  }, [sel]);

  const shown = useMemo(() => {
    const s = q.toLowerCase();
    return (sources ?? []).filter((x) => `${x.label} ${x.customer} ${x.description}`.toLowerCase().includes(s)).slice(0, 60);
  }, [sources, q]);

  const close = () => {
    setOpen(false);
    setSel(null);
    setLines(null);
    setQ("");
  };

  const doImport = () => {
    const chosen = (lines ?? []).filter((l) => picked.has(l.id));
    onImport(
      chosen.map((l) => ({
        ...l,
        id: uid(),
        // Ordering state belongs to the source job, not this one.
        status: mode === "build" ? "required" : undefined,
        poRef: undefined,
      })),
    );
    close();
  };

  const total = (lines ?? []).filter((l) => picked.has(l.id)).reduce((s, l) => s + l.qty * l.unitCost, 0);

  return (
    <>
      <Button size="sm" icon={<FileInput className="size-3.5" />} onClick={() => setOpen(true)}>
        Import BOM
      </Button>
      <Modal
        open={open}
        onClose={close}
        width="max-w-4xl"
        title="Import parts from another BOM"
        description="Pick a quote revision or build. Its parts are added to the end of this BOM (labour isn't copied). You can undo the import."
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={!lines || picked.size === 0} onClick={doImport}>
              Add {picked.size || ""} part{picked.size === 1 ? "" : "s"} to this BOM
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-[320px_1fr]">
          <div>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
              <input autoFocus className="field h-9 pl-8 text-sm" placeholder="Quote #, MTR #, customer…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="max-h-[420px] divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
              {!sources && (
                <li className="flex items-center gap-2 px-3 py-6 text-sm text-gray-500">
                  <Loader2 className="size-4 animate-spin" /> Loading BOMs…
                </li>
              )}
              {sources && shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">No BOMs match.</li>}
              {shown.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => setSel(s)}
                    className={cx("w-full px-3 py-2 text-left hover:bg-gray-50", sel?.key === s.key && "bg-brand-50 hover:bg-brand-50")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-gray-900">{s.label}</span>
                      <Badge tone={s.kind === "build" ? "teal" : "blue"} dot={false}>
                        {s.parts} parts
                      </Badge>
                    </div>
                    <div className="truncate text-xs text-gray-500">
                      {s.customer} — {s.description.replace(/_/g, " ")}
                      {s.projectId === projectId && " (this project)"}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            {!sel ? (
              <div className="flex h-full min-h-40 items-center justify-center rounded-lg border border-dashed border-gray-300 text-sm text-gray-500">
                Choose a BOM on the left to preview its parts.
              </div>
            ) : !lines ? (
              <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-gray-500">
                <Loader2 className="size-4 animate-spin" /> Loading parts…
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 font-medium text-gray-700">
                    <input
                      type="checkbox"
                      className="accent-brand-600"
                      checked={picked.size === lines.length}
                      onChange={(e) => setPicked(e.target.checked ? new Set(lines.map((l) => l.id)) : new Set())}
                    />
                    Select all ({lines.length})
                  </label>
                  <span className="text-gray-500 tabular">{money(total)} parts cost</span>
                </div>
                <div className="max-h-[400px] overflow-y-auto rounded-lg border border-gray-200">
                  <table className="w-full text-[13px]">
                    <tbody className="divide-y divide-gray-100">
                      {lines.map((l) => (
                        <tr key={l.id} className="hover:bg-gray-50">
                          <td className="w-8 px-3 py-1.5">
                            <input
                              type="checkbox"
                              className="accent-brand-600"
                              checked={picked.has(l.id)}
                              onChange={() =>
                                setPicked((s) => {
                                  const n = new Set(s);
                                  if (n.has(l.id)) n.delete(l.id);
                                  else n.add(l.id);
                                  return n;
                                })
                              }
                            />
                          </td>
                          <td className="w-24 px-2 py-1.5 font-mono text-xs font-semibold">{l.partNumber || "—"}</td>
                          <td className="px-2 py-1.5 text-gray-700">{l.description}</td>
                          <td className="w-16 px-2 py-1.5 text-right tabular">
                            {l.qty} {l.uom}
                          </td>
                          <td className="w-24 px-3 py-1.5 text-right tabular">{money(l.qty * l.unitCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
