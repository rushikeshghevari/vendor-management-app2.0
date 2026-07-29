import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { Button, EmptyState, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { formatRelativeTime } from '@utils/index';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../services/notifications.api';
import { navigateToNotificationTarget } from '../utils/navigateToNotificationTarget';
import type { AppNotification } from '../types/notifications.types';

const PAGE_SIZE = 20;

function NotificationRow({
  notification,
  onPress,
}: {
  notification: AppNotification;
  onPress: (notification: AppNotification) => void;
}) {
  const requirementName = typeof notification.metadata?.requirementName === 'string' ? notification.metadata.requirementName : null;
  const quotationNumber = typeof notification.metadata?.quotationNumber === 'string' ? notification.metadata.quotationNumber : null;

  return (
    <Pressable
      onPress={() => onPress(notification)}
      accessibilityRole="button"
      className={[
        'flex-row border-b border-neutral-100 px-lg py-md',
        notification.isRead ? 'bg-white' : 'bg-primary-50',
      ].join(' ')}
    >
      <View className="mr-sm mt-[6px] h-2 w-2 rounded-full" style={{
        backgroundColor: notification.isRead ? 'transparent' : colors.primary[600],
      }} />
      <View className="flex-1">
        <View className="flex-row items-center justify-between">
          <Text
            className={['text-sm flex-1 mr-xs', notification.isRead ? 'font-medium' : 'font-bold', 'text-neutral-900'].join(' ')}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          <View
            className={[
              'px-xs py-[2px] rounded',
              notification.isRead ? 'bg-neutral-100' : 'bg-primary-100',
            ].join(' ')}
          >
            <Text
              className={[
                'text-[10px] font-semibold',
                notification.isRead ? 'text-neutral-500' : 'text-primary-700',
              ].join(' ')}
            >
              {notification.isRead ? 'Read' : 'Unread'}
            </Text>
          </View>
        </View>

        <Text className="mt-[2px] text-sm text-neutral-600">{notification.body}</Text>

        {requirementName || quotationNumber ? (
          <View className="mt-xs flex-row flex-wrap gap-x-sm">
            {requirementName ? (
              <Text className="text-xs font-medium text-neutral-700">
                Requirement: <Text className="font-normal text-neutral-600">{requirementName}</Text>
              </Text>
            ) : null}
            {quotationNumber ? (
              <Text className="text-xs font-medium text-neutral-700">
                Quotation: <Text className="font-normal text-neutral-600">{quotationNumber}</Text>
              </Text>
            ) : null}
          </View>
        ) : null}

        <Text className="mt-xs text-xs text-neutral-400">
          {formatRelativeTime(notification.createdAt)}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Notification feed — search-free (unlike `UsersListScreen`, there's
 * nothing here worth searching), same server-side infinite-scroll
 * pagination pattern otherwise: each `page` is its own RTK Query cache
 * entry, accumulated into `items`, reset to page 1 on pull-to-refresh.
 * Tapping a row marks it read (if it wasn't already) and hands off to
 * `navigateToNotificationTarget` for the deep link — the same resolver
 * a push notification's own tap uses (see `usePushNotifications.ts`), so
 * in-app and push taps land on the same screen for the same notification.
 */
export function NotificationsScreen() {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AppNotification[]>([]);

  const { data, isFetching, isError, refetch } = useGetNotificationsQuery({
    page,
    limit: PAGE_SIZE,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: isMarkingAllRead }] = useMarkAllNotificationsReadMutation();

  useEffect(() => {
    if (!data) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems((prev) => (page === 1 ? data.items : [...prev, ...data.items]));
  }, [data, page]);

  const handleRefresh = useCallback(() => {
    if (page !== 1) {
      setPage(1);
    } else {
      void refetch();
    }
  }, [page, refetch]);

  const handleLoadMore = useCallback(() => {
    if (!isFetching && data?.meta.hasNextPage) {
      setPage((prev) => prev + 1);
    }
  }, [isFetching, data]);

  const handlePressNotification = useCallback(
    (notification: AppNotification) => {
      if (!notification.isRead) {
        void markRead(notification.id);
      }
      navigateToNotificationTarget({
        type: notification.type,
        entityType: notification.entityType,
        entityId: notification.entityId,
      });
    },
    [markRead],
  );

  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Notifications" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Notifications" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load notifications"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Notifications" showBack scrollable={false}>
      {data && data.unreadCount > 0 ? (
        <View className="flex-row items-center justify-between px-lg pb-sm pt-md">
          <Text className="text-sm text-neutral-500">
            {data.unreadCount} unread notification{data.unreadCount === 1 ? '' : 's'}
          </Text>
          <Button
            label="Mark all read"
            variant="ghost"
            size="sm"
            loading={isMarkingAllRead}
            onPress={() => void markAllRead()}
          />
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationRow notification={item} onPress={handlePressNotification} />
        )}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && page === 1 && items.length > 0}
            onRefresh={handleRefresh}
            tintColor={colors.primary[600]}
            colors={[colors.primary[600]]}
          />
        }
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          <EmptyState
            icon={<Bell size={40} color={colors.neutral[300]} />}
            title="No notifications yet"
            description="Approval requests, status changes, and mentions will show up here."
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />
    </ScreenContainer>
  );
}
