import { Pressable, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { colors } from '@theme/index';
import { useGetNotificationsQuery } from '@modules/notifications';

export interface NotificationBellProps {
  onPress: () => void;
}

/**
 * Bell icon + unread-count badge, shown in `AppHeader` on every screen.
 * Reads the real `unreadCount` off `GET /notifications` — a cheap
 * `limit: 1` call, since the backend computes that count across the whole
 * list server-side, not just the returned page (see
 * `notifications.dto.ts`'s `NotificationListResponseDto`). `AppHeader`
 * mounts this on every screen, but RTK Query dedupes identical-args
 * queries into one shared subscription, so that's one polled request for
 * the whole app, not one per screen.
 */
export function NotificationBell({ onPress }: NotificationBellProps) {
  const { data } = useGetNotificationsQuery({ limit: 1 });
  const unreadCount = data?.unreadCount ?? 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Notifications, ${unreadCount} unread`}
      hitSlop={8}
      className="h-9 w-9 items-center justify-center rounded-full bg-neutral-100 active:bg-neutral-200"
    >
      <Bell size={17} color={colors.neutral[700]} />
      {unreadCount > 0 ? (
        <View className="absolute right-1 top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-danger-600 px-[3px]">
          <Text className="text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
