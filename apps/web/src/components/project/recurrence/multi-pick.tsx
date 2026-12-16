import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxValue,
} from "@/components/ui/combobox";

export type PickOption = { value: string; label: string };

type MultiPickProps = {
  id: string;
  options: PickOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  emptyText: string;
  disabled?: boolean;
};

/** Pick several options as removable chips; ids that no longer exist are ignored. */
export default function MultiPick({
  id,
  options,
  selected,
  onChange,
  placeholder,
  emptyText,
  disabled,
}: MultiPickProps) {
  const value = options.filter((option) => selected.includes(option.value));
  return (
    <Combobox
      items={options}
      multiple
      value={value}
      onValueChange={(next: PickOption[]) => onChange(next.map((o) => o.value))}
      isItemEqualToValue={(item, current) => item.value === current.value}
      disabled={disabled}
    >
      <ComboboxChips>
        <ComboboxValue>
          {(chips: PickOption[]) => (
            <>
              {chips.map((chip) => (
                <ComboboxChip aria-label={chip.label} key={chip.value}>
                  {chip.label}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput id={id} placeholder={placeholder} />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxPopup>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: PickOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}
