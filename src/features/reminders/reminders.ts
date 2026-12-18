import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from '../../lib/platform';

const ID = 1;

/** Android: nhắc học mỗi ngày vào giờ đã chọn ("HH:MM"); null để tắt. */
export async function scheduleDailyReminder(time: string | null): Promise<string> {
  if (!isNative) return 'Chỉ có trên app Android. Trên iPhone, dùng ứng dụng Phím tắt.';
  await LocalNotifications.cancel({ notifications: [{ id: ID }] }).catch(() => {});
  if (!time) return 'Đã tắt nhắc học.';
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return 'Chưa cấp quyền thông báo cho app.';
  const [hour, minute] = time.split(':').map(Number);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: ID,
        title: 'Nihongo',
        body: 'Đến giờ ôn tiếng Nhật rồi! 🍵',
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  });
  return `Sẽ nhắc lúc ${time} mỗi ngày.`;
}
