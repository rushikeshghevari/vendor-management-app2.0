import { Text, View } from 'react-native';
import Constants from 'expo-constants';
import { ShieldCheck } from 'lucide-react-native';
import { Card, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';

/** Reached from the avatar's ProfileMenu — app name/version come from `app.config.ts` via `expo-constants`, not hardcoded here. */
export function AboutApplicationScreen() {
  const appName = Constants.expoConfig?.name ?? 'Vendor Management';
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <ScreenContainer title="About Application" showBack>
      <View className="items-center p-lg">
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-primary-600">
          <ShieldCheck size={30} color={colors.white} />
        </View>
        <Text className="mt-md text-lg font-bold text-neutral-900">{appName}</Text>
        <Text className="mt-[2px] text-sm text-neutral-500">Version {version}</Text>

        <Card shadow="sm" className="mt-xl w-full">
          <Text className="text-sm leading-5 text-neutral-600">
            Vendor Management is an enterprise procurement platform for managing requirements,
            vendors, quotations, purchase orders, and payments end to end.
          </Text>
        </Card>
      </View>
    </ScreenContainer>
  );
}
