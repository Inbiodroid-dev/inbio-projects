import { useState } from "react";
import {
  OwnershipGapsDialog,
  type OwnershipGapsState,
} from "./ownership-gaps-dialog";
import { LabelScopeNoticeDialog } from "./label-scope-notice-dialog";
import { SubtaskAssigneeNoticeDialog } from "./subtask-assignee-notice-dialog";

// One notice at a time: what is missing comes first, then how subtasks work,
// then how project and workspace labels work.
export function OwnershipNotices() {
  const [gaps, setGaps] = useState<OwnershipGapsState>({
    open: false,
    settled: false,
  });

  const [subtasks, setSubtasks] = useState<OwnershipGapsState>({
    open: false,
    settled: false,
  });

  return (
    <>
      <OwnershipGapsDialog onStateChange={setGaps} />
      <SubtaskAssigneeNoticeDialog
        suspended={!gaps.settled || gaps.open}
        onStateChange={setSubtasks}
      />
      <LabelScopeNoticeDialog
        suspended={
          !gaps.settled || gaps.open || !subtasks.settled || subtasks.open
        }
      />
    </>
  );
}
