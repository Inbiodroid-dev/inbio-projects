import { ArrowDownToLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";

type Props = {
  /** The column's name, so each button is told apart by assistive tech. */
  field: string;
  count: number;
  disabled?: boolean;
  onClick: () => void;
};

/** Copies the first row's value of a column to every task. */
export default function ApplyFirstButton({
  field,
  count,
  disabled,
  onClick,
}: Props) {
  const { t } = useTranslation();
  const label = t("tasks:advancedEdit.applyFirstTo", { field, count });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        <ArrowDownToLine className="size-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}
