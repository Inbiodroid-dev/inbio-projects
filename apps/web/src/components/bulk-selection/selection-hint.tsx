import { useTranslation } from "react-i18next";
import { getModifierKeyText } from "@/hooks/use-keyboard-shortcuts";

export default function SelectionHint() {
  const { t } = useTranslation();
  return (
    <span className="hidden text-xs text-muted-foreground sm:inline">
      {t("tasks:bulk.selectionHint", { modifier: getModifierKeyText() })}
    </span>
  );
}
