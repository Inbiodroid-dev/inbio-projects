import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type MyTasksRole = "assignee" | "collaborator";

type MyTasksRoleToggleProps = {
  value: MyTasksRole;
  onChange: (value: MyTasksRole) => void;
};

export function MyTasksRoleToggle({ value, onChange }: MyTasksRoleToggleProps) {
  const { t } = useTranslation();
  const options: Array<{ value: MyTasksRole; label: string }> = [
    { value: "assignee", label: t("workspace:myTasks.role.assignee") },
    { value: "collaborator", label: t("workspace:myTasks.role.collaborator") },
  ];

  return (
    <fieldset className="inline-flex items-center gap-0.5">
      <legend className="sr-only">{t("workspace:myTasks.role.label")}</legend>
      {options.map((option) => (
        <Button
          key={option.value}
          variant={value === option.value ? "secondary" : "ghost"}
          size="xs"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(value !== option.value && "text-muted-foreground")}
        >
          {option.label}
        </Button>
      ))}
    </fieldset>
  );
}
