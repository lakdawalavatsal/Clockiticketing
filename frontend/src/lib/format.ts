export function formatDateTime(isoDateTime: string): string {
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime;
  }
  return parsed.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function hasEventStarted(isoDateTime: string): boolean {
  const timestamp = Date.parse(isoDateTime);
  return !Number.isNaN(timestamp) && timestamp <= Date.now();
}
