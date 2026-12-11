/** Labels are stored trimmed; two names clash when they match ignoring case. */
export function normalizeLabelName(name: string) {
  return name.trim();
}

export function labelNameKey(name: string) {
  return name.trim().toLowerCase();
}
