/** "15 phút nữa", "3 giờ nữa", "ngày mai", "5 ngày nữa". */
export function relativeTime(t: number, now = Date.now()): string {
  const diff = t - now;
  if (diff <= 60_000) return 'bây giờ';
  const min = Math.round(diff / 60_000);
  if (min < 60) return `${min} phút nữa`;
  const hours = Math.round(diff / 3_600_000);
  if (hours < 24) return `${hours} giờ nữa`;
  const days = Math.round(diff / 86_400_000);
  return days === 1 ? 'ngày mai' : `${days} ngày nữa`;
}

export function formatDate(t: number): string {
  return new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
