import { Pressable, Text, View } from 'react-native';
import { Avatar, Badge, Card } from '@components/index';
import type { ManagedUser } from '../types/users.types';
import { USER_STATUS_BADGE_VARIANT, USER_STATUS_LABEL } from './userStatusMeta';

export interface UserCardProps {
  user: ManagedUser;
  onPress: () => void;
}

/** List-row card: avatar, name, employee ID + department, role, status. Actions (Edit/Reset/Activate) live on the Details screen, not here. */
export function UserCard({ user, onPress }: UserCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${user.firstName} ${user.lastName}`}
    >
      <Card shadow="sm" className="mb-sm flex-row items-center">
        <Avatar firstName={user.firstName} size={44} />
        <View className="ml-sm flex-1 pr-sm">
          <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
            {user.firstName} {user.lastName}
          </Text>
          <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
            {user.employeeId ?? '—'} · {user.department?.name ?? 'No department'}
          </Text>
          <Text className="mt-[2px] text-xs font-medium text-primary-600" numberOfLines={1}>
            {user.role.name}
          </Text>
        </View>
        <Badge
          label={USER_STATUS_LABEL[user.status]}
          variant={USER_STATUS_BADGE_VARIANT[user.status]}
        />
      </Card>
    </Pressable>
  );
}
