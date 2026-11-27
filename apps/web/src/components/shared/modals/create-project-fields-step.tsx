import { useTranslation } from "react-i18next";
import CustomFieldEditor from "@/components/project/custom-field-editor";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";

type CreateProjectFieldsStepProps = {
  projectId: string;
  onDone: () => void;
};

function CreateProjectFieldsStep({
  projectId,
  onDone,
}: CreateProjectFieldsStepProps) {
  const { t } = useTranslation();
  const { data: fields } = useGetCustomFieldsByProject(projectId);
  const hasFields = (fields?.length ?? 0) > 0;

  return (
    <>
      <DialogHeader className="px-3 pt-4 pb-1 gap-1.5">
        <DialogTitle>
          {t("common:modals.createProject.fieldsStepTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("common:modals.createProject.fieldsStepDescription")}
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[60vh] overflow-y-auto px-3 pb-2">
        <CustomFieldEditor projectId={projectId} />
      </div>

      <DialogFooter>
        <Button
          type="button"
          size="sm"
          variant={hasFields ? "default" : "outline"}
          onClick={onDone}
        >
          {hasFields
            ? t("common:modals.createProject.fieldsStepDone")
            : t("common:modals.createProject.fieldsStepSkip")}
        </Button>
      </DialogFooter>
    </>
  );
}

export default CreateProjectFieldsStep;
