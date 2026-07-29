import { Pressable } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors, shadows } from '@theme/index';

export interface FabProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
}

/** Floating action button — fixed bottom-right over a screen's scrollable content, for the one "prominent create" action a list screen wants. Generic enough to reuse anywhere a screen needs one, not just Requirements. */
export function Fab({ icon: Icon, onPress, accessibilityLabel }: FabProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="absolute bottom-lg right-lg h-14 w-14 items-center justify-center rounded-full bg-primary-600 active:bg-primary-700"
      style={shadows.lg}
    >
      <Icon size={26} color={colors.white} strokeWidth={2.25} />
    </Pressable>
  );
}
