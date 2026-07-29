import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '@modules/auth/screens';
import type { AuthStackParamList } from './types';

/**
 * Unauthenticated flow. `ForgotPassword` isn't registered yet — Phase 6
 * only requires a Login screen for auth-testing.
 */
const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
    </Stack.Navigator>
  );
}
