export const URGENCY = {
  high: { label: 'Urgent' },
  medium: { label: 'Today' },
  low: { label: 'Anytime' },
};

export const STATUS_LABEL = {
  pending: 'Open',
  accepted: 'Taken',
  completed: 'Done',
  cancelled: 'Cancelled',
};

export function timeAgo(date) {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function initials(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}
