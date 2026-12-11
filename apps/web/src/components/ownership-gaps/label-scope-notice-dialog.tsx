import { FolderKanban, Globe, Type } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  hasSeenOwnershipGaps,
  labelScopeNoticeSeenKey,
  markOwnershipGapsSeen,
} from "@/lib/ownership-gaps-seen";
import { OwnershipGapRule } from "./ownership-gap-rule";

type LabelScopeNoticeDialogProps = {
  /** Another notice is on screen or still being decided; wait for it. */
  suspended: boolean;
};

// Explains once, to everyone, that labels now belong to a project or to the
// workspace, and what happens when their names collide.
export function LabelScopeNoticeDialog({
  suspended,
}: LabelScopeNoticeDialogProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const key = labelScopeNoticeSeenKey(user?.id);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    setSeen(key ? hasSeenOwnershipGaps(key) : true);
  }, [key]);

  const open = Boolean(key) && !seen && !suspended;
  const dismiss = () => {
    if (key) markOwnershipGapsSeen(key);
    setSeen(true);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <DialogContent
        className="max-w-md sm:translate-y-[18vh]"
        showCloseButton={false}
      >
        <DialogHeader className="gap-1.5 pb-4">
          <DialogTitle>{t("workspace:labelScopeNotice.title")}</DialogTitle>
          <DialogDescription>
            {t("workspace:labelScopeNotice.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 px-6 pb-6">
          <OwnershipGapRule
            icon={FolderKanban}
            title={t("workspace:labelScopeNotice.projectTitle")}
            body={t("workspace:labelScopeNotice.projectBody")}
          />
          <OwnershipGapRule
            icon={Globe}
            title={t("workspace:labelScopeNotice.workspaceTitle")}
            body={t("workspace:labelScopeNotice.workspaceBody")}
          />
          <OwnershipGapRule
            icon={Type}
            title={t("workspace:labelScopeNotice.namesTitle")}
            body={t("workspace:labelScopeNotice.namesBody")}
          />
        </div>

        <DialogFooter>
          <Button type="button" size="sm" onClick={dismiss}>
            {t("workspace:labelScopeNotice.dismiss")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
