import { Image, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LoadingDots } from '@components/index';
import { colors } from '@theme/index';
import logo from '@assets/images/logo.png';
import { AuthBackground } from '../components/AuthBackground';

export interface LoadingScreenProps {
  message?: string;
}

/**
 * Shown by `RootNavigator` while `useAuthBootstrap` checks SecureStore for
 * a stored session and validates it against `GET /auth/me` — the gap
 * between "redux-persist has rehydrated" (`SplashScreen`) and "we actually
 * know whether this user is still logged in." Deliberately the same
 * static composition as `SplashScreen`'s resting state (no re-entrance
 * animation) so the handoff between the two doesn't read as a different
 * screen.
 */
export function LoadingScreen({ message = 'Checking your session…' }: LoadingScreenProps) {
  return (
    <View className="flex-1 items-center justify-center bg-neutral-50 px-lg">
      <View className="relative w-full items-center overflow-hidden">
        <AuthBackground />

        <Image source={logo} style={{ width: 84, height: 84 }} resizeMode="contain" />

        <View className="mt-md items-center">
          <Text className="text-center text-xl font-bold text-neutral-900">
            Vendor Management System
          </Text>
          <Text className="mt-xs text-center text-xs font-medium text-neutral-400">
            Enterprise Procurement Platform
          </Text>
          <LinearGradient
            colors={[colors.primary[600], colors.success[600]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ marginTop: 12, height: 3, width: 44, borderRadius: 2 }}
          />
        </View>

        <View className="mt-2xl items-center">
          <LoadingDots />
          <Text className="mt-sm text-xs font-medium text-neutral-400">{message}</Text>
        </View>
      </View>
    </View>
  );
}
