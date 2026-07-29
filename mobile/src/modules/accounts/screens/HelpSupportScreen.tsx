import { Linking, Pressable, Text, View } from 'react-native';
import { Mail, MessageCircleQuestion } from 'lucide-react-native';
import { Card, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';

const SUPPORT_EMAIL = 'support@yourcompany.com';

/** Reached from the avatar's ProfileMenu — same support email as the Login screen's footer, kept consistent across the app. */
export function HelpSupportScreen() {
  return (
    <ScreenContainer title="Help & Support" showBack>
      <View className="p-lg">
        <Card shadow="sm" className="items-center py-xl">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-50">
            <MessageCircleQuestion size={26} color={colors.primary[600]} />
          </View>
          <Text className="mt-md text-center text-base font-semibold text-neutral-900">
            Need help with something?
          </Text>
          <Text className="mt-xs text-center text-sm text-neutral-500">
            Reach out to your System Administrator or IT Helpdesk and we&rsquo;ll get you sorted.
          </Text>
        </Card>

        <Pressable
          onPress={() => {
            void Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
          }}
          accessibilityRole="button"
          className="mt-md flex-row items-center rounded-lg border border-neutral-200 bg-white p-md active:bg-neutral-50"
        >
          <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary-50">
            <Mail size={16} color={colors.primary[600]} />
          </View>
          <View className="ml-sm flex-1">
            <Text className="text-xs text-neutral-500">Email Support</Text>
            <Text className="text-sm font-medium text-neutral-900">{SUPPORT_EMAIL}</Text>
          </View>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}
