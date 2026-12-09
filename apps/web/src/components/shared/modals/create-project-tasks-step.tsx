import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function CreateProjectTasksStep({
  onStart,
  onSkip,
}: {
  onStart: () => void;
  onSkip: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {t("common:modals.createProject.tasksStepTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("common:modals.createProject.tasksStepDescription")}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onSkip}>
          {t("common:modals.createProject.tasksStepSkip")}
        </Button>
        <Button type="button" onClick={onStart}>
          {t("common:modals.createProject.tasksStepStart")}
        </Button>
      </DialogFooter>
    </>
  );
}
