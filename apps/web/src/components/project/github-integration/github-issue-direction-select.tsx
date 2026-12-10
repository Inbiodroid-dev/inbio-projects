import { useTranslation } from "react-i18next";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const issueDirections = ["both", "incoming", "outgoing", "off"] as const;
export type IssueDirection = (typeof issueDirections)[number];

type Props = {
  value: IssueDirection;
  disabled?: boolean;
  onChange: (direction: IssueDirection) => void;
};

/** Which way this repository's issues sync with Kaneo. */
export function GithubIssueDirectionSelect({
  value,
  disabled,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const label = (direction: IssueDirection) =>
    t(`settings:githubIntegration.issueDirection.${direction}`);
  const items = issueDirections.map((direction) => ({
    value: direction,
    label: label(direction),
  }));
  return (
    <Select
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (issueDirections.includes(next as IssueDirection))
          onChange(next as IssueDirection);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={t("settings:githubIntegration.issueDirectionTitle")}
        className="w-full sm:max-w-64"
      >
        <SelectValue>{label(value)}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
