import { useEffect } from 'react';
import { Image, Text, View } from 'react-native';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { LoadingDots } from '@components/index';
import { colors } from '@theme/index';
import logo from '@assets/images/logo.png';
import { AuthBackground } from '../components/AuthBackground';

/**
 * Shown as `PersistGate`'s loading fallback (see `App.tsx`) — the gap
 * between app launch and redux-persist rehydration. Mirrors the login
 * screen's identity (logo, gradient divider, node background) and calls
 * `ExpoSplashScreen.hideAsync()` on mount so the native splash crossfades
 * straight into this rather than a blank flash in between.
 */
export function SplashScreen() {
  useEffect(() => {
    void ExpoSplashScreen.hideAsync();
  }, []);

  return (
    <View className="flex-1 items-center justify-center bg-neutral-50 px-lg">
      <View className="relative w-full items-center overflow-hidden">
        <AuthBackground />

        <Animated.View entering={ZoomIn.duration(500)}>
          <Image source={logo} style={{ width: 84, height: 84 }} resizeMode="contain" />
        </Animated.View>

        <Animated.View entering={FadeIn.duration(500).delay(150)} className="mt-md items-center">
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
        </Animated.View>

        <Animated.View entering={FadeIn.duration(400).delay(400)} className="mt-2xl">
          <LoadingDots />
        </Animated.View>
      </View>
    </View>
  );
}
