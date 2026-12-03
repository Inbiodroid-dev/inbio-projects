import { UserRound, Users } from "lucide-react";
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
  markOwnershipGapsSeen,
  subtaskAssigneeNoticeSeenKey,
} from "@/lib/ownership-gaps-seen";
import { OwnershipGapRule } from "./ownership-gap-rule";
import type { OwnershipGapsState } from "./ownership-gaps-dialog";

type SubtaskAssigneeNoticeDialogProps = {
  /** Another notice is on screen or still being decided; wait for it. */
  suspended: boolean;
  /** Lets the next notice wait until this one is settled and closed. */
  onStateChange?: (state: OwnershipGapsState) => void;
};

// Explains once, to everyone, that a subtask's assignee is its parent's and
// that whoever helps goes in as a collaborator.
export function SubtaskAssigneeNoticeDialog({
  suspended,
  onStateChange,
}: SubtaskAssigneeNoticeDialogProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const key = subtaskAssigneeNoticeSeenKey(user?.id);
  const [seen, setSeen] = useState(true);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    setSeen(key ? hasSeenOwnershipGaps(key) : true);
    setChecked(true);
  }, [key]);

  const open = Boolean(key) && !seen && !suspended;
  useEffect(() => {
    onStateChange?.({ open, settled: checked && !suspended });
  }, [open, checked, suspended, onStateChange]);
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
          <DialogTitle>
            {t("workspace:subtaskAssigneeNotice.title")}
          </DialogTitle>
          <DialogDescription>
            {t("workspace:subtaskAssigneeNotice.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 px-6 pb-6">
          <OwnershipGapRule
            icon={UserRound}
            title={t("workspace:subtaskAssigneeNotice.assigneeTitle")}
            body={t("workspace:subtaskAssigneeNotice.assigneeBody")}
          />
          <OwnershipGapRule
            icon={Users}
            title={t("workspace:subtaskAssigneeNotice.helpersTitle")}
            body={t("workspace:subtaskAssigneeNotice.helpersBody")}
          />
        </div>

        <DialogFooter>
          <Button type="button" size="sm" onClick={dismiss}>
            {t("workspace:subtaskAssigneeNotice.dismiss")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
