"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Download, File, FileImage, FileSpreadsheet, FileText, Loader2, Mail, Paperclip, Trash2, Upload } from "lucide-react";
import type { Attachment } from "@/lib/types";
import { deleteAttachment } from "@/lib/actions";
import { dateTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Field } from "./ui";
import { run, toast } from "./toast";

export const ATTACHMENT_CATEGORIES = ["Customer email", "Quote / PO", "Drawing / schematic", "Specification", "Photo", "Other"];

const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function iconFor(a: Attachment) {
  const n = a.name.toLowerCase();
  if (/\.(msg|eml)$/.test(n) || a.category === "Customer email") return Mail;
  if (/\.(xlsx?|csv)$/.test(n)) return FileSpreadsheet;
  if (/\.(png|jpe?g|gif|webp|heic)$/.test(n)) return FileImage;
  if (/\.(pdf|docx?|txt|rtf)$/.test(n)) return FileText;
  return File;
}

/** Files attached to a quote or build: customer emails (.msg/.eml), PDFs, Word, drawings — any type. */
export function Attachments({
  projectId,
  attachments,
  canDeleteAll,
  userName,
}: {
  projectId: string;
  attachments: Attachment[];
  canDeleteAll: boolean;
  userName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [category, setCategory] = useState(ATTACHMENT_CATEGORIES[0]);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("All");
  const input = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length) return;
    const big = list.find((f) => f.size > 4 * 1024 * 1024);
    if (big) return toast(`${big.name} is larger than 4 MB`, "error");
    setBusy(true);
    const fd = new FormData();
    list.forEach((f) => fd.append("file", f));
    fd.append("category", category);
    fd.append("note", note);
    try {
      const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/attachments`, { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Upload failed");
      toast(`Attached ${list.length} file${list.length > 1 ? "s" : ""}`);
      setNote("");
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed", "error");
    }
    setBusy(false);
  };

  const cats = ["All", ...ATTACHMENT_CATEGORIES.filter((c) => attachments.some((a) => a.category === c))];
  const shown = [...attachments].reverse().filter((a) => filter === "All" || a.category === filter);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Paperclip className="size-4 text-gray-400" /> Attachments
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500">{attachments.length}</span>
          </span>
        }
        padded={false}
        actions={
          cats.length > 2 && (
            <div className="flex flex-wrap gap-1">
              {cats.map((c) => (
                <button
                  key={c}
                  onClick={() => setFilter(c)}
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${filter === c ? "bg-ink-900 text-white" : "text-gray-500 hover:bg-gray-100"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          )
        }
      >
        {shown.length === 0 ? (
          <EmptyState icon={<Paperclip className="size-5" />} title="No files attached yet">
            Drop the customer&apos;s RFQ email, specs, drawings or the sent quote here so everything lives with the project.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((a) => {
              const Icon = iconFor(a);
              const href = `/api/projects/${encodeURIComponent(projectId)}/attachments/${a.id}`;
              return (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50/60">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                    <Icon className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a href={href} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-gray-900 hover:text-brand-700">
                      {a.name}
                    </a>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                      <Badge tone={a.category === "Customer email" ? "blue" : "slate"} dot={false}>
                        {a.category}
                      </Badge>
                      <span>{size(a.size)}</span>
                      <span>
                        {a.uploadedBy} · {dateTime(a.uploadedAt)}
                      </span>
                      <span className="capitalize text-gray-400">{a.stage} stage</span>
                    </div>
                    {a.note && <p className="mt-0.5 text-xs text-gray-600">{a.note}</p>}
                  </div>
                  <a href={`${href}?download`} className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="Download" aria-label={`Download ${a.name}`}>
                    <Download className="size-4" />
                  </a>
                  {(canDeleteAll || a.uploadedBy === userName) && (
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete ${a.name}?`)) return;
                        const r = await run(deleteAttachment(projectId, a.id), "Attachment deleted");
                        if (r.ok) router.refresh();
                      }}
                      className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete"
                      aria-label={`Delete ${a.name}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Add files">
        <div className="space-y-3">
          <Field label="Type">
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {ATTACHMENT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Note" hint="optional">
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Original RFQ from David, 3 Nov" />
          </Field>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              upload(e.dataTransfer.files);
            }}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm transition ${
              drag ? "border-brand-500 bg-brand-50 text-brand-700" : "border-gray-300 text-gray-500 hover:border-gray-400 hover:bg-gray-50"
            }`}
          >
            {busy ? <Loader2 className="size-6 animate-spin" /> : <Upload className="size-6" />}
            <span className="font-medium text-gray-700">{busy ? "Uploading…" : "Drop files here or click to choose"}</span>
            <span className="text-xs">Emails (.msg / .eml — drag straight from Outlook), PDF, Word, Excel, images, CAD… up to 4 MB each</span>
          </button>
          <input ref={input} type="file" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
          <Button className="w-full" onClick={() => input.current?.click()} disabled={busy} icon={<Paperclip className="size-4" />}>
            Choose files
          </Button>
        </div>
      </Card>
    </div>
  );
}
