import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Badge, Button, Card } from '@components/index';
// Imported from its own file rather than the `@navigation/index` barrel —
// that barrel also exports RootNavigator/MainStack, which import back into
// `@modules/auth/screens`, and going through it here would close that
// loop into a require cycle.
import { ProtectedRoute } from '@navigation/ProtectedRoute';
import { useAppSelector } from '@store/hooks';
import { Role } from '@constants/index';
import { useLogoutMutation, useRefreshTokenMutation } from '../services/auth.api';

/**
 * Phase 6 temporary auth-testing UI — NOT the final authenticated app
 * shell. Exists only to exercise, against the real backend, everything
 * that isn't observable from the login screen alone: role/permission
 * loading, `ProtectedRoute` gating, logout, and manual token refresh.
 * `MainStack` points here temporarily instead of `Tabs`.
 */
export function AuthDebugScreen() {
  const user = useAppSelector((state) => state.auth.user);
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();
  const [refresh, { isLoading: isRefreshing }] = useRefreshTokenMutation();
  const [refreshResult, setRefreshResult] = useState<string | null>(null);

  const handleRefresh = async (): Promise<void> => {
    setRefreshResult(null);
    try {
      const result = await refresh().unwrap();
      setRefreshResult(`New access token issued (…${result.accessToken.slice(-8)})`);
    } catch {
      setRefreshResult('Refresh failed');
    }
  };

  return (
    <ScrollView className="flex-1 bg-neutral-50">
      <View className="p-lg">
        <Card className="mb-lg">
          <Text className="mb-sm text-xl font-bold text-neutral-900">Signed in</Text>
          <Text className="text-base text-neutral-700">
            {user?.firstName} {user?.lastName}
          </Text>
          <Text className="mb-sm text-sm text-neutral-500">{user?.email}</Text>
          <Badge label={user?.roleName ?? 'Unknown role'} variant="primary" />
        </Card>

        <Card className="mb-lg">
          <Text className="mb-sm text-base font-semibold text-neutral-900">
            Permissions ({user?.permissions.length ?? 0})
          </Text>
          <View className="flex-row flex-wrap gap-xs">
            {(user?.permissions ?? []).map((code) => (
              <Badge key={code} label={code} variant="neutral" />
            ))}
          </View>
        </Card>

        <ProtectedRoute
          allowedRoles={[Role.SuperAdmin]}
          fallback={
            <Card className="mb-lg">
              <Text className="text-sm text-neutral-500">
                Admin-only section hidden — current role does not have access.
              </Text>
            </Card>
          }
        >
          <Card className="mb-lg">
            <Text className="text-sm text-success-700">
              Admin-only section visible — ProtectedRoute role check passed.
            </Text>
          </Card>
        </ProtectedRoute>

        <Card className="mb-lg">
          <Button
            label="Test token refresh"
            variant="outline"
            loading={isRefreshing}
            onPress={() => {
              void handleRefresh();
            }}
          />
          {refreshResult ? (
            <Text className="mt-sm text-sm text-neutral-600">{refreshResult}</Text>
          ) : null}
        </Card>

        <Button
          label="Log out"
          variant="danger"
          loading={isLoggingOut}
          onPress={() => {
            void logout();
          }}
        />
      </View>
    </ScrollView>
  );
}
