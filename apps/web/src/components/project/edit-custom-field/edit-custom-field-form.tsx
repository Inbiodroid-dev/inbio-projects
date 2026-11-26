import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { Button } from "@/components/ui/button";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import useUpdateCustomField from "@/hooks/mutations/custom-field/use-update-custom-field";
import { HttpError } from "@/lib/http-error";
import { toast } from "@/lib/toast";
import {
  buildUpdateBody,
  draftsFromField,
  hasOptions,
  minOptionCount,
  newOptionDraft,
  type OptionDraft,
  validateEdit,
} from "./option-drafts";
import OptionRow from "./option-row";

// Static keys, so the strings stay extractable.
const OPTION_ERROR_KEYS = {
  optionEmpty: "settings:customFields.errorOptionEmpty",
  optionDuplicate: "settings:customFields.errorOptionDuplicate",
  minOptions: "settings:customFields.errorMinOptions",
} as const;

type EditCustomFieldFormProps = {
  field: CustomFieldDefinition;
  onClose: () => void;
};

function EditCustomFieldForm({ field, onClose }: EditCustomFieldFormProps) {
  const { t } = useTranslation();
  const { mutateAsync: updateField, isPending } = useUpdateCustomField(
    field.projectId,
  );

  const [name, setName] = useState(field.name);
  const [drafts, setDrafts] = useState<OptionDraft[]>(() =>
    draftsFromField(field),
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const errors = validateEdit(field, name, drafts);
  const body = buildUpdateBody(field, name, drafts);
  const shown = submitted ? errors : {};
  const showsOptions = hasOptions(field);

  const addOption = () => {
    const draft = newOptionDraft();
    setDrafts((current) => [...current, draft]);
    setFocusId(draft.id);
  };

  const failureMessage = (error: unknown) => {
    if (error instanceof HttpError && error.status === 409)
      return t("settings:customFields.editConflict");
    if (error instanceof HttpError && error.status === 400)
      return t("settings:customFields.editOptionInUse");
    return t("settings:customFields.editError");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.options || !body) return;

    try {
      await updateField({ id: field.id, body });
      toast.success(t("settings:customFields.editSuccess"));
      onClose();
    } catch (error) {
      toast.error(failureMessage(error));
    }
  };

  return (
    <form className="contents" onSubmit={handleSubmit} noValidate>
      <DialogHeader>
        <DialogTitle>{t("settings:customFields.editTitle")}</DialogTitle>
        <DialogDescription>
          {t("settings:customFields.editDescription")}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-5">
          <Field invalid={Boolean(shown.name)}>
            <FieldLabel htmlFor="edit-custom-field-name">
              {t("settings:customFields.nameLabel")}
            </FieldLabel>
            <Input
              id="edit-custom-field-name"
              type="text"
              value={name}
              disabled={isPending}
              placeholder={t("settings:customFields.namePlaceholder")}
              onChange={(event) => setName(event.target.value)}
            />
            {shown.name && (
              <FieldError match>
                {t("settings:customFields.errorNameRequired")}
              </FieldError>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {t(`settings:customFields.types.${field.type}`)}
              </span>
              {field.required && (
                <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {t("settings:customFields.required")}
                </span>
              )}
            </div>
          </Field>

          {showsOptions && (
            <Field invalid={Boolean(shown.options)}>
              <p
                id="edit-custom-field-options-label"
                className="font-medium text-sm"
              >
                {t("settings:customFields.optionsLabel")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("settings:customFields.optionsHint")}
              </p>
              <ul
                aria-labelledby="edit-custom-field-options-label"
                className="flex flex-col gap-2"
              >
                {drafts.map((draft, index) => (
                  <OptionRow
                    key={draft.id}
                    draft={draft}
                    number={index + 1}
                    invalid={
                      Boolean(shown.options) && draft.value.trim() === ""
                    }
                    disabled={isPending}
                    focusOnMount={draft.id === focusId}
                    onChange={(value) =>
                      setDrafts((current) =>
                        current.map((item) =>
                          item.id === draft.id ? { ...item, value } : item,
                        ),
                      )
                    }
                    onRemove={() =>
                      setDrafts((current) =>
                        current.filter((item) => item.id !== draft.id),
                      )
                    }
                    onEnter={addOption}
                  />
                ))}
              </ul>
              {shown.options && (
                <FieldError match>
                  {t(OPTION_ERROR_KEYS[shown.options], {
                    count: minOptionCount(field.type),
                  })}
                </FieldError>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={addOption}
                className="self-start gap-1"
              >
                <Plus className="size-3.5" />
                {t("settings:customFields.addOption")}
              </Button>
            </Field>
          )}
        </div>
      </DialogPanel>
      <DialogFooter>
        <DialogClose
          render={<Button type="button" variant="ghost" />}
          disabled={isPending}
        >
          {t("common:actions.cancel")}
        </DialogClose>
        <Button type="submit" disabled={isPending || !body}>
          {isPending
            ? t("settings:customFields.saving")
            : t("settings:customFields.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default EditCustomFieldForm;
