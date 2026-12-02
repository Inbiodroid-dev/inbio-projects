import { useState } from "react";
import {
  OwnershipGapsDialog,
  type OwnershipGapsState,
} from "./ownership-gaps-dialog";
import { SubtaskAssigneeNoticeDialog } from "./subtask-assignee-notice-dialog";

// One notice at a time: what is missing comes first, then how subtasks work.
export function OwnershipNotices() {
  const [gaps, setGaps] = useState<OwnershipGapsState>({
    open: false,
    settled: false,
  });

  return (
    <>
      <OwnershipGapsDialog onStateChange={setGaps} />
      <SubtaskAssigneeNoticeDialog suspended={!gaps.settled || gaps.open} />
    </>
  );
}
