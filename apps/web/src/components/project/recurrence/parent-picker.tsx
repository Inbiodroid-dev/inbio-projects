import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from "@/components/ui/combobox";

/** A parent task: `hint` carries its ticket number and status so it can be found without the exact title. */
export type ParentOption = { value: string; label: string; hint: string };

type Props = {
  value: string | null;
  options: ParentOption[];
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  emptyText: string;
};

const matches = (option: ParentOption, query: string) => {
  const needle = query.trim().toLowerCase();
  return (
    needle === "" ||
    `${option.label} ${option.hint}`.toLowerCase().includes(needle)
  );
};

/** Searchable single pick over the project's parent tasks; filters in memory as you type. */
export default function ParentPicker({
  value,
  options,
  onChange,
  label,
  placeholder,
  emptyText,
}: Props) {
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <Combobox
      items={options}
      value={selected}
      onValueChange={(next: ParentOption | null) =>
        next && onChange(next.value)
      }
      itemToStringLabel={(option: ParentOption) => option.label}
      isItemEqualToValue={(item, current) => item.value === current.value}
      filter={matches}
    >
      <ComboboxInput aria-label={label} placeholder={placeholder} />
      <ComboboxPopup>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: ParentOption) => (
            <ComboboxItem key={item.value} value={item}>
              <div className="flex min-w-0 flex-col">
                <span className="truncate">{item.label}</span>
                {item.hint && (
                  <span className="text-muted-foreground text-xs">
                    {item.hint}
                  </span>
                )}
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}
