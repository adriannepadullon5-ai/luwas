export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : pluralForm ?? `${singular}s`;
}

/** One-line status shown above the SOS button on Student Home. */
export function locationStatusText({
  permissionLabel,
  fixSource,
  manualName,
  fixChecked,
}: {
  permissionLabel?: string;
  fixSource?: string;
  manualName?: string;
  fixChecked?: boolean;
}): string {
  if (fixSource === 'manual') {
    return `Location: ${manualName ?? 'campus landmark'} (selected)`;
  }
  if (fixChecked && fixSource === 'unavailable') {
    return 'Location: No GPS fix — choose a landmark';
  }
  return `Location: ${permissionLabel ?? 'checking…'}`;
}

export function initialsFrom(name: string): string {
  return name
    .replace(/^(Engr\.|Dr\.|Atty\.|Mr\.|Ms\.)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}
