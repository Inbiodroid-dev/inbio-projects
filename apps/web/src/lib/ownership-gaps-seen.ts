// The ownership notice is shown once per person and workspace. It is remembered
// in this browser only: signing in somewhere else shows it again, which is
// harmless because the dialog only appears while something is still missing.
const PREFIX = "ownership-gaps-seen";

export function ownershipGapsSeenKey(
  userId: string | undefined,
  workspaceId: string | undefined,
) {
  return userId && workspaceId ? `${PREFIX}:${userId}:${workspaceId}` : null;
}

export function hasSeenOwnershipGaps(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function markOwnershipGapsSeen(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage can be unavailable; the notice may simply show again.
  }
}
