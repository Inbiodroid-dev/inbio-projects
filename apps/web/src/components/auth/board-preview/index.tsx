import { useTranslation } from "react-i18next";
import { PreviewCard } from "./preview-card";
import { PreviewColumn } from "./preview-column";

export function BoardPreview() {
  const { t } = useTranslation();

  return (
    <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card text-xs shadow-lg">
      <div className="flex h-11 items-center gap-2 border-b border-border px-4">
        <img src="/logo-inbio.png" alt="" className="size-5 object-contain" />
        <span className="font-semibold">Inbioprojects</span>
        <span className="text-muted-foreground">/</span>
        <span className="truncate text-muted-foreground">
          {t("auth:boardPreview.board")}
        </span>
      </div>
      <div className="flex gap-2 p-3">
        <PreviewColumn title={t("auth:boardPreview.todo")}>
          <PreviewCard priorityClassName="bg-warning" />
          <PreviewCard priorityClassName="bg-info" />
          <PreviewCard priorityClassName="bg-muted-foreground/40" />
        </PreviewColumn>
        <PreviewColumn title={t("auth:boardPreview.inProgress")}>
          <PreviewCard priorityClassName="bg-info" />
          {/* Travels one column to the right: its width plus padding and gap. */}
          <PreviewCard
            priorityClassName="bg-success"
            className="relative z-10 motion-safe:animate-board-card"
          />
        </PreviewColumn>
        <PreviewColumn title={t("auth:boardPreview.done")}>
          <PreviewCard priorityClassName="bg-success" />
        </PreviewColumn>
      </div>
    </div>
  );
}
