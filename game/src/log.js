// The discovery log: the running record of what the survey found, shown in the side panel
// and read aloud to screen readers. Each entry carries the mission clock at the moment it
// was written, so the log reads as a flight record, not a scoreboard.

export const LOG_CAPACITY = 40;

/** A fresh, empty log. */
export function createLog() {
  return { entries: [] };
}

/** Append an entry; the newest sits first. */
export function addEntry(log, clock, text) {
  log.entries.unshift({ clock, text });
  if (log.entries.length > LOG_CAPACITY) log.entries.length = LOG_CAPACITY;
}

/** The entries to show in the panel, newest first. */
export function recentEntries(log, count) {
  return log.entries.slice(0, count);
}

/** Mission clock as MM:SS. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
