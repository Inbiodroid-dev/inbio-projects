import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { resolveLabelColor } from "@/lib/label-color";
import type { Label } from "./model";

type Props = {
  /** Every label the project offers; repeated names collapse into one. */
  labels: Label[];
  /** The selected label names. */
  value: string[];
  onChange: (names: string[]) => void;
  disabled?: boolean;
  label: string;
};

const dot = (color: string) => (
  <span
    aria-hidden="true"
    className="inline-block size-2 shrink-0 rounded-full"
    style={{ backgroundColor: resolveLabelColor(color) }}
  />
);

/** Selected labels as chips, and a searchable checklist behind a "+". */
export default function LabelsCell({
  labels,
  value,
  onChange,
  disabled,
  label,
}: Props) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const options = labels.filter(
    (item, index, all) =>
      item.taskId === null &&
      all.findIndex(
        (candidate) =>
          candidate.taskId === null && candidate.name === item.name,
      ) === index,
  );
  const byName = new Map(options.map((item) => [item.name, item]));
  const shown = options.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const toggle = (name: string, checked: boolean) =>
    onChange(
      (checked
        ? [...value, name]
        : value.filter((item) => item !== name)
      ).sort(),
    );
  return (
    <div className="flex min-w-36 flex-wrap items-center gap-1">
      {value.map((name) => (
        <span
          key={name}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 py-0.5 pr-1 pl-2 text-xs"
        >
          {dot(byName.get(name)?.color ?? "")}
          {name}
          <button
            type="button"
            disabled={disabled}
            aria-label={`${t("tasks:advancedEdit.labelsRemove")} ${name}`}
            className="rounded-full p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
            onClick={() => toggle(name, false)}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <Popover onOpenChange={(open) => open || setSearch("")}>
        <PopoverTrigger
          disabled={disabled}
          aria-label={label}
          className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent className="w-60 p-0" align="start">
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <Search
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("tasks:advancedEdit.labelsSearch")}
              aria-label={t("tasks:advancedEdit.labelsSearch")}
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
          <ul className="max-h-64 overflow-auto p-1">
            {shown.map((item) => (
              <li key={item.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                  <Checkbox
                    checked={value.includes(item.name)}
                    onCheckedChange={(checked) =>
                      toggle(item.name, checked === true)
                    }
                  />
                  {dot(item.color)}
                  {item.name}
                </label>
              </li>
            ))}
            {!shown.length && (
              <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                {t("tasks:advancedEdit.labelsEmpty")}
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}
