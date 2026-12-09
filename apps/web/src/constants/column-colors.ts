// Status colors are stored as these keys; the values are saturated enough to
// read on both the light and the dark board.
const columnColors = [
  { value: "gray", label: "Gray", color: "#8d99ae" },
  { value: "blue", label: "Blue", color: "#3b82f6" },
  { value: "teal", label: "Teal", color: "#14b8a6" },
  { value: "green", label: "Green", color: "#22c55e" },
  { value: "yellow", label: "Yellow", color: "#facc15" },
  { value: "orange", label: "Orange", color: "#fb923c" },
  { value: "red", label: "Red", color: "#f43f5e" },
  { value: "pink", label: "Pink", color: "#ec4899" },
  { value: "purple", label: "Purple", color: "#a855f7" },
];

// Meaning first: waiting is neutral, working is warm, reviewing is distinct,
// finished is green. Blue stays free so it never reads as a stage by itself.
export const DEFAULT_COLUMN_COLOR_KEYS: Record<string, string> = {
  "to-do": "gray",
  "in-progress": "yellow",
  "in-review": "purple",
  done: "green",
};

// For custom statuses without a stored color, in workflow order.
export const CUSTOM_COLUMN_COLOR_KEYS = [
  "blue",
  "orange",
  "teal",
  "pink",
  "red",
];

export default columnColors;
