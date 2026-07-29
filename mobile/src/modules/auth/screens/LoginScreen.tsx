import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableWithoutFeedback,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, SlideInUp, ZoomIn } from 'react-native-reanimated';
import { ClipboardCheck, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react-native';
import { colors } from '@theme/index';
import logo from '@assets/images/logo.png';
import { AuthBackground } from '../components/AuthBackground';
import { FeatureCard } from '../components/FeatureCard';
import { Footer } from '../components/Footer';
import { LoginForm } from '../components/LoginForm';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Secure Authentication',
    description: 'Your data is always protected.',
    color: 'primary',
  },
  {
    icon: Users,
    title: 'Role Based Access',
    description: 'The right access for the right people.',
    color: 'success',
  },
  {
    icon: FileSpreadsheet,
    title: 'Quotation Management',
    description: 'Streamline vendor quotations.',
    color: 'primary',
  },
  {
    icon: ClipboardCheck,
    title: 'Approval Workflow',
    description: 'Fast, transparent & accountable.',
    color: 'success',
  },
] as const;

/** Devices shorter than this always scroll; everything else fits in one screen when the keyboard is closed. */
const SCROLL_FALLBACK_HEIGHT = 640;

/** True while the keyboard is visible — used to re-enable scrolling so a focused field never ends up hidden behind it. */
function useIsKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return visible;
}

/**
 * Vendor Management System — Login.
 *
 * Sized to fit in one screen without scrolling on normal phones: the
 * content is a single `flex-1 justify-between` column so it distributes
 * itself across whatever height is available rather than relying on fixed
 * margins. Scrolling only kicks in on very short devices or while the
 * keyboard is open (so a focused field/button is never left hidden).
 *
 * Keyboard handling: Android's window already resizes natively
 * (`windowSoftInputMode="adjustResize"`, Expo's default — see the
 * `KeyboardAvoidingView` below), iOS gets `padding` behavior since it has
 * no equivalent, and `LoginForm` scrolls whichever field is focused above
 * the keyboard itself (see `scrollFieldAboveKeyboard` there). Tapping
 * outside a field (`TouchableWithoutFeedback`) or starting to scroll
 * (`keyboardDismissMode="on-drag"`) dismisses the keyboard.
 *
 * `SafeAreaView`/`LinearGradient`/`Animated.View` aren't NativeWind-interop'd
 * in this project (only core RN components are), so their own outer
 * layout uses plain `style`; `className` is used everywhere it's safe to.
 */
export function LoginScreen() {
  const { height } = useWindowDimensions();
  const isKeyboardVisible = useIsKeyboardVisible();
  const scrollEnabled = height < SCROLL_FALLBACK_HEIGHT || isKeyboardVisible;
  const scrollViewRef = useRef<ScrollView>(null);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.neutral[50] }}
      edges={['top', 'bottom', 'left', 'right']}
    >
      {/* No `behavior` on Android: the manifest already sets
          `windowSoftInputMode="adjustResize"` (Expo's default), which
          resizes the whole window natively — stacking KeyboardAvoidingView's
          own height-adjustment on top of that double-counts the keyboard
          and produces janky, incorrect movement. iOS has no OS-level resize
          equivalent, so it still needs `padding` here. */}
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            {/* `justify-between` distributes space assuming 4 sibling
                blocks; the header and features/footer blocks below render
                `null` while the keyboard is open, leaving only 2 —
                `justify-between` would then shove those two to the extreme
                top/bottom of the resized (post-keyboard) space instead of
                keeping them naturally stacked, pushing the form down toward
                (or behind) the keyboard. `justify-start` avoids that. */}
            <View
              className={`flex-1 px-lg pb-sm pt-sm ${isKeyboardVisible ? 'justify-start' : 'justify-between'}`}
            >
              {isKeyboardVisible ? null : (
                <View className="relative items-center overflow-hidden">
                  <AuthBackground />

                  <Animated.View entering={ZoomIn.duration(450)}>
                    <Image source={logo} style={{ width: 68, height: 68 }} resizeMode="contain" />
                  </Animated.View>

                  <Animated.View
                    entering={FadeIn.duration(500).delay(120)}
                    className="mt-xs items-center"
                  >
                    <Text className="text-center text-2xl font-bold text-neutral-900">
                      Vendor Management System
                    </Text>
                    <Text className="mt-xs text-center text-xs font-medium text-neutral-400">
                      Enterprise Procurement Platform
                    </Text>
                    <LinearGradient
                      colors={[colors.primary[600], colors.success[600]]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{ marginTop: 8, height: 3, width: 44, borderRadius: 2 }}
                    />
                  </Animated.View>
                </View>
              )}

              <Animated.View
                entering={FadeIn.duration(500).delay(180)}
                className="items-center mb-md"
              >
                <Text className="text-lg font-bold text-neutral-900">Welcome Back</Text>
                <Text className="mt-xs text-xs font-medium text-neutral-500">
                  Sign in to continue
                </Text>
              </Animated.View>

              <Animated.View entering={SlideInUp.duration(450).delay(150)}>
                <LoginForm scrollViewRef={scrollViewRef} />
              </Animated.View>

              {isKeyboardVisible ? null : (
                <>
                  <Animated.View entering={FadeIn.duration(500).delay(300)}>
                    <View className="mb-xs flex-row items-center justify-center">
                      <View className="h-px flex-1 bg-neutral-200" />
                      <Text className="mx-sm text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                        Why Teams Trust Us
                      </Text>
                      <View className="h-px flex-1 bg-neutral-200" />
                    </View>
                    <View className="flex-row gap-x-xs">
                      {FEATURES.map((feature) => (
                        <FeatureCard
                          key={feature.title}
                          icon={feature.icon}
                          title={feature.title}
                          description={feature.description}
                          color={feature.color}
                        />
                      ))}
                    </View>
                  </Animated.View>

                  <Animated.View entering={FadeIn.duration(500).delay(380)} className="pt-sm">
                    <Footer />
                  </Animated.View>
                </>
              )}
            </View>
          </TouchableWithoutFeedback>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
