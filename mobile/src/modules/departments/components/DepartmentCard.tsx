import { Pressable, Text, View } from 'react-native';
import { Pencil } from 'lucide-react-native';
import { Badge, Card } from '@components/index';
import { colors } from '@theme/index';
import type { Department } from '../types/departments.types';
import { DEPARTMENT_STATUS_BADGE_VARIANT, DEPARTMENT_STATUS_LABEL } from './departmentStatusMeta';

export interface DepartmentCardProps {
  department: Department;
  onPress: () => void;
  /** Omitted entirely (not just disabled) for read-only users — see `useDepartmentPermissions`. */
  onEdit?: () => void;
}

/** Premium list-row card: name/code/status up top, created date + edit action below. */
export function DepartmentCard({ department, onPress, onEdit }: DepartmentCardProps) {
  const createdLabel = new Date(department.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={department.name}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {department.name}
            </Text>
            <Text className="mt-[2px] text-xs font-medium text-neutral-500">{department.code}</Text>
          </View>
          <Badge
            label={DEPARTMENT_STATUS_LABEL[department.status]}
            variant={DEPARTMENT_STATUS_BADGE_VARIANT[department.status]}
          />
        </View>

        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-xs text-neutral-400">Created {createdLabel}</Text>
          {onEdit ? (
            <Pressable
              onPress={onEdit}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${department.name}`}
              className="flex-row items-center rounded-md bg-primary-50 px-sm py-[4px] active:bg-primary-100"
            >
              <Pencil size={13} color={colors.primary[600]} strokeWidth={2.25} />
              <Text className="ml-[4px] text-xs font-medium text-primary-700">Edit</Text>
            </Pressable>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}
