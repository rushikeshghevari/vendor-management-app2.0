import './global.css';

import { NavigationContainer } from '@react-navigation/native';
// Importing gesture-handler this early (before other app code runs) is
// required so it can install its native event handling setup — the
// named import alone is enough to trigger that, no separate bare import needed.
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { Provider as ReduxProvider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { SplashScreen } from '@modules/auth/screens';
import { linking, navigationRef, RootNavigator } from '@navigation/index';
import { persistor, store } from '@store/index';

// Keep the native splash (the static `splash.png`) on screen until our own
// `SplashScreen` component below has mounted and calls `hideAsync()` — with
// `fade: true` this crossfades into it instead of a hard cut, so the
// native → JS handoff reads as one continuous branded moment. `setOptions`
// configures the native side and only works in a real dev/production
// build — Expo Go logs a warning and ignores it, so skip the call there.
void ExpoSplashScreen.preventAutoHideAsync();
if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
  void ExpoSplashScreen.setOptions({ duration: 400, fade: true });
}

/**
 * App composition root: state (Redux + persistence) → safe area / gesture
 * handling → navigation. `RootNavigator` handles the auth-bootstrap
 * loading state and the Auth/Main split; `SplashScreen` only covers the
 * earlier redux-persist rehydration gap.
 */
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ReduxProvider store={store}>
          <PersistGate loading={<SplashScreen />} persistor={persistor}>
            <NavigationContainer ref={navigationRef} linking={linking}>
              {/* Edge-to-edge is mandatory (not optional) on modern Android
                  targets — the status bar is always a transparent overlay,
                  not a separately-colored strip; the screen underneath
                  (AppHeader, always a white background — see
                  ScreenContainer/AppHeader) shows straight through it, so
                  "dark" icons are the correct, permanent choice here. "auto"
                  instead follows the OS's light/dark preference, which
                  picked invisible icons on a device in system dark mode —
                  this app has no dark theme, so "auto" is never right. */}
              <StatusBar style="dark" />
              <RootNavigator />
            </NavigationContainer>
          </PersistGate>
        </ReduxProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
