import { Settings } from 'lucide-react-native';
import { PlaceholderScreen } from '@components/index';

/** Reached from the Settings screen's "App Settings" row — theme/language/notification preferences aren't built yet, so this stays a real, reachable placeholder rather than fabricated toggles. */
export function AppSettingsScreen() {
  return (
    <PlaceholderScreen
      icon={Settings}
      title="App Settings"
      description="Theme, language and notification preferences will live here."
      showBack
    />
  );
}
