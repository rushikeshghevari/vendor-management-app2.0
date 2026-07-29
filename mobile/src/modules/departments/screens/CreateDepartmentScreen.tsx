import { useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FileText } from 'lucide-react-native';
import { z } from 'zod';
import { Card, GradientButton, Input, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { useCreateDepartmentMutation } from '../services/departments.api';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateDepartment'>;

const createDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(100, 'Department name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .or(z.literal('')),
});

type CreateDepartmentValues = z.infer<typeof createDepartmentSchema>;

/** Create screen — Super Admin/CEO only, gated one level up by `useDepartmentPermissions` (the "Add" button on the list is hidden otherwise). */
export function CreateDepartmentScreen({ navigation }: Props) {
  const [createDepartment, { isLoading }] = useCreateDepartmentMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateDepartmentValues>({
    resolver: zodResolver(createDepartmentSchema),
    defaultValues: { name: '', description: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createDepartment({
        name: values.name,
        description: values.description ? values.description : null,
      }).unwrap();
      navigation.replace('DepartmentDetails', { departmentId: created.id });
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not create the department. Please try again.');
    }
  });

  return (
    <ScreenContainer title="Create Department" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Department Name"
                placeholder="e.g. Purchase"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.name?.message}
                leftIcon={<Building2 size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Description"
                placeholder="What does this department do? (optional)"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={{ minHeight: 84, paddingTop: 14 }}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.description?.message}
                leftIcon={<FileText size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          {serverError ? (
            <Text className="mt-sm text-center text-sm text-danger-600">{serverError}</Text>
          ) : null}

          <View className="mt-md">
            <GradientButton
              label="Create Department"
              loading={isLoading}
              onPress={() => {
                void onSubmit();
              }}
            />
          </View>
        </Card>
      </View>
    </ScreenContainer>
  );
}
