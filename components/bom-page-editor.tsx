"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Bom, QuoteDoc, ReviewComment } from "@/lib/types";
import { saveBuildBom, saveRevision } from "@/lib/actions";
import { BomEditor, type CatalogInfo } from "./bom-editor";
import { ReviewComments, type FocusLine } from "./review-comments";
import { SaveBar } from "./save-bar";
import { useEditable } from "./use-dirty";

type Target = { kind: "quote"; projectId: string; rev: number; quote: QuoteDoc } | { kind: "build"; projectId: string };

export function BomPageEditor({
  target,
  bom,
  editable,
  catalog,
  exportName,
  title,
  showMargin = true,
  comments,
  canComment = false,
}: {
  target: Target;
  bom: Bom;
  editable: boolean;
  catalog: Record<string, CatalogInfo>;
  exportName: string;
  title?: string;
  showMargin?: boolean;
  /** Review comments for this stage; omit to hide the panel */
  comments?: ReviewComment[];
  canComment?: boolean;
}) {
  const router = useRouter();
  const [focus, setFocus] = useState<FocusLine | null>(null);

  // Every change saves automatically; undo/redo/revert in the floating bar.
  const ed = useEditable(
    bom,
    async (b) => {
      const r =
        target.kind === "quote" ? await saveRevision(target.projectId, target.rev, target.quote, b) : await saveBuildBom(target.projectId, b);
      if (!r.ok) throw new Error(r.error);
      router.refresh();
      return true;
    },
    { key: target.kind === "quote" ? `bom:${target.projectId}:${target.rev}` : `buildbom:${target.projectId}`, autosave: editable },
  );

  const lineComments: Record<string, number> = {};
  for (const c of comments ?? []) if (c.lineId && !c.resolved) lineComments[c.lineId] = (lineComments[c.lineId] ?? 0) + 1;

  return (
    <>
      <BomEditor
        bom={ed.value}
        onChange={ed.setValue}
        editable={editable}
        mode={target.kind}
        catalog={catalog}
        exportName={exportName}
        title={title}
        showMargin={showMargin}
        projectId={target.projectId}
        lineComments={comments ? lineComments : undefined}
        onLineComment={
          comments ? (l) => setFocus({ id: l.id, label: `${l.partNumber ? l.partNumber + " " : ""}${l.description}`.slice(0, 80) }) : undefined
        }
      />
      {comments && (
        <div className="mt-6 max-w-3xl">
          <ReviewComments
            projectId={target.projectId}
            comments={comments}
            rev={target.kind === "quote" ? target.rev : undefined}
            canComment={canComment}
            focus={focus}
            onClearFocus={() => setFocus(null)}
          />
        </div>
      )}
      <SaveBar ed={ed} />
    </>
  );
}
