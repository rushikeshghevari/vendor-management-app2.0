import { forwardRef, useState } from 'react';
import { Pressable, type TextInput } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { colors } from '@theme/index';
import { Input, type InputProps } from '../Input/Input';

export type PasswordInputProps = Omit<InputProps, 'secureTextEntry' | 'rightElement'>;

/**
 * `Input` specialized for passwords — adds a show/hide toggle instead of
 * requiring every screen to wire that up by hand.
 */
export const PasswordInput = forwardRef<TextInput, PasswordInputProps>(
  function PasswordInput(props, ref) {
    const [visible, setVisible] = useState(false);

    return (
      <Input
        ref={ref}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        rightElement={
          <Pressable
            onPress={() => setVisible((current) => !current)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? (
              <EyeOff size={20} color={colors.neutral[400]} />
            ) : (
              <Eye size={20} color={colors.neutral[400]} />
            )}
          </Pressable>
        }
        {...props}
      />
    );
  },
);
