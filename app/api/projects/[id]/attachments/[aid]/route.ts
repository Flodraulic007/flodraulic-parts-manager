import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import type { Project } from "@/lib/types";

const INLINE = /^(application\/pdf|image\/|text\/plain)/;

/** Open (PDF/images/text) or download (everything else, e.g. .msg/.eml/.docx) an attachment. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const p = await store().get<Project>("projects", id);
  const meta = p?.attachments?.find((a) => a.id === aid);
  if (!meta) return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  const file = await store().getFile(aid);
  if (!file) return NextResponse.json({ error: "File missing" }, { status: 404 });
  const download = new URL(request.url).searchParams.has("download") || !INLINE.test(file.type);
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
