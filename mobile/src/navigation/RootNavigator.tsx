import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoadingScreen, SetNewPasswordScreen } from '@modules/auth/screens';
import { VendorRegisterScreen } from '@modules/vendors/screens';
import { useAuthBootstrap } from '@modules/auth/hooks';
import { useAppSelector } from '@store/hooks';
import { AuthStack } from './AuthStack';
import { MainStack } from './MainStack';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Switches between the unauthenticated, forced-password-change, and
 * authenticated app shells based on Redux auth state — the only piece of
 * routing logic that reads Redux directly. Renders `LoadingScreen` instead
 * of a navigator while `useAuthBootstrap`/`useVendorAuthBootstrap` are
 * still validating their respective stored sessions against the backend,
 * so neither `isAuthenticated` flag ever drives navigation before that
 * check has actually resolved.
 *
 * `mustChangePassword` takes priority over rendering `Main` whenever
 * they're both true — a user who hasn't replaced their temporary password
 * never sees the Dashboard, matching the access-token-level block
 * `authMiddleware` enforces server-side (see `SetNewPasswordScreen`'s own
 * doc comment for how that gate lifts automatically on success).
 *
 * Staff and vendor sessions are independent (separate slices, separate
 * SecureStore keys, separate JWTs — see `store/slices/vendorAuth.slice.ts`)
 * so both flags could theoretically be true on the same device at once;
 * staff takes priority in that case. When neither is authenticated, both
 * `Auth` (staff login, the default) and `VendorAuth` (reached only via the
 * `vendormanagement://vendor-register/:token` / `vendor-login` deep links —
 * see `linking.ts`) stay mounted so either can be the initial screen.
 */
export function RootNavigator() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const mustChangePassword = useAppSelector(
    (state) => state.auth.user?.mustChangePassword ?? false,
  );
  const { isBootstrapping } = useAuthBootstrap();

  if (isBootstrapping) {
    return <LoadingScreen />;
  }

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName={isAuthenticated ? (mustChangePassword ? 'SetNewPassword' : 'Main') : 'Auth'}
    >
      {isAuthenticated ? (
        mustChangePassword ? (
          <Stack.Screen name="SetNewPassword" component={SetNewPasswordScreen} />
        ) : (
          <Stack.Screen name="Main" component={MainStack} />
        )
      ) : (
        <Stack.Screen name="Auth" component={AuthStack} />
      )}
      <Stack.Screen name="VendorRegister" component={VendorRegisterScreen} />
    </Stack.Navigator>
  );
}
