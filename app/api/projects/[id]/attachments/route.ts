import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { store } from "@/lib/store";
import { requireUser } from "@/lib/auth";
import { uid } from "@/lib/format";
import type { Project } from "@/lib/types";

// Vercel functions accept request bodies up to ~4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;

/** Attach files (customer emails, PDFs, Word docs, drawings…) to a quote or build. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const p = await store().get<Project>("projects", id);
  if (!p) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const form = await request.formData();
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  const tooBig = files.find((f) => f.size > MAX_BYTES);
  if (tooBig) return NextResponse.json({ error: `${tooBig.name} is larger than 4 MB` }, { status: 413 });
  const category = String(form.get("category") || "Other").slice(0, 40);
  const note = String(form.get("note") || "").slice(0, 300);

  p.attachments ??= [];
  for (const f of files) {
    const aid = uid();
    await store().putFile(aid, Buffer.from(await f.arrayBuffer()), f.type || "application/octet-stream");
    p.attachments.push({
      id: aid,
      name: f.name,
      size: f.size,
      type: f.type,
      category,
      note,
      stage: p.stage,
      uploadedAt: new Date().toISOString(),
      uploadedBy: user.name,
    });
  }
  p.activity.unshift({
    at: new Date().toISOString(),
    user: user.name,
    kind: "info",
    text: `Attached ${files.length === 1 ? files[0].name : `${files.length} files`} (${category})`,
  });
  p.updatedAt = new Date().toISOString();
  await store().put("projects", p);
  revalidatePath("/", "layout");
  return NextResponse.json({ attachments: p.attachments });
}
