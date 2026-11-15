import { notFound } from "next/navigation";
import { getProject } from "@/lib/data";
import { requireUser } from "@/lib/auth";
import { Attachments } from "@/components/attachments";

export default async function AttachmentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, user] = await Promise.all([getProject(id), requireUser()]);
  if (!p) notFound();
  return (
    <div className="px-4 py-6 sm:px-8">
      <Attachments projectId={p.id} attachments={p.attachments ?? []} canDeleteAll={user.role === "manager"} userName={user.name} />
    </div>
  );
}
