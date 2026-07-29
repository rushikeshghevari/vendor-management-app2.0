import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { colors } from '@theme/index';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
}

/** Generic labeled checkbox — the "Remember me" control on the login card, reusable anywhere else a boolean toggle with a label is needed. */
export function Checkbox({ checked, onChange, label, disabled = false }: CheckboxProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      hitSlop={8}
      className="flex-row items-center"
    >
      <View
        className={[
          'h-5 w-5 items-center justify-center rounded-md border-2',
          checked ? 'border-primary-600 bg-primary-600' : 'border-neutral-300 bg-white',
          disabled ? 'opacity-50' : '',
        ].join(' ')}
      >
        {checked ? (
          <Animated.View entering={ZoomIn.duration(150)}>
            <Check size={13} color={colors.white} strokeWidth={3} />
          </Animated.View>
        ) : null}
      </View>
      {label ? <Text className="ml-sm text-sm text-neutral-600">{label}</Text> : null}
    </Pressable>
  );
}
