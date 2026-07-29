import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '@modules/auth/screens';
import { VendorRegisterScreen } from '@modules/vendors/screens';
import type { AuthStackParamList } from './types';

/**
 * Unauthenticated flow — includes Login for staff and VendorRegister for public vendor link access.
 */
const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Login">
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="VendorRegister" component={VendorRegisterScreen} />
    </Stack.Navigator>
  );
}
