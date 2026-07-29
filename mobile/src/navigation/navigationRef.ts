import { createNavigationContainerRef } from '@react-navigation/native';

/**
 * App-wide routes reachable from the shared `AppHeader`/`ProfileMenu`,
 * which are mounted at varying navigator depths (tab root vs. pushed
 * stack screen) — a local `useNavigation()` there would type-check
 * against whichever navigator happens to be nearest, which isn't
 * consistent across call sites. Dispatching from the container ref
 * instead lets React Navigation resolve the route against whichever
 * navigator currently owns it ("Navigating without the navigation prop"
 * in the React Navigation docs); the loose typing below is intentional —
 * the ref is generic over the whole app's route tree, not any one
 * navigator's param list.
 */
export type HeaderNavigationTarget =
  'Notifications' | 'Profile' | 'ChangePassword' | 'Settings' | 'HelpSupport' | 'AboutApp';

export const navigationRef = createNavigationContainerRef();

export function navigateFromHeader(target: HeaderNavigationTarget): void {
  if (navigationRef.isReady()) {
    navigationRef.navigate(target as never);
  }
}
