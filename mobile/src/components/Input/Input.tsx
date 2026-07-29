import { forwardRef, useCallback, useState, type ReactNode } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '@theme/index';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  /** Icon/adornment rendered inside the field on the right (e.g. a password show/hide toggle) — see `PasswordInput`. */
  rightElement?: ReactNode;
  /** Icon rendered inside a small tinted badge on the left (e.g. a mail/lock glyph). */
  leftIcon?: ReactNode;
}

/** Matches whatever `TextInputProps['onFocus']`/`onBlur` actually resolve to in this environment (Reanimated globally augments these), rather than hardcoding `NativeSyntheticEvent<TextInputFocusEventData>`. */
type FocusEvt = Parameters<NonNullable<TextInputProps['onFocus']>>[0];
type BlurEvt = Parameters<NonNullable<TextInputProps['onBlur']>>[0];

/**
 * Generic themed text input. `forwardRef` so it works directly with
 * React Hook Form's `<Controller render={({ field }) => <Input ... />} />`
 * pattern. The focus/error border color animates smoothly via a
 * Reanimated shared value on the wrapping container — the border lives
 * there rather than on the `TextInput` itself, since
 * `Animated.createAnimatedComponent(TextInput)` doesn't type-check
 * against plain `NativeSyntheticEvent<TextInputFocusEventData>` handlers.
 */
export const Input = forwardRef<TextInput, InputProps>(function Input(
  {
    label,
    error,
    helperText,
    className,
    rightElement,
    leftIcon,
    style,
    onFocus,
    onBlur,
    ...inputProps
  },
  ref,
) {
  const [isFocused, setIsFocused] = useState(false);
  const focusProgress = useSharedValue(0);

  const handleFocus = useCallback(
    (event: FocusEvt) => {
      setIsFocused(true);
      focusProgress.value = withTiming(1, { duration: 150 });
      onFocus?.(event);
    },
    [focusProgress, onFocus],
  );

  const handleBlur = useCallback(
    (event: BlurEvt) => {
      setIsFocused(false);
      focusProgress.value = withTiming(0, { duration: 150 });
      onBlur?.(event);
    },
    [focusProgress, onBlur],
  );

  const animatedBorderStyle = useAnimatedStyle(() => ({
    borderColor: error
      ? colors.danger[500]
      : interpolateColor(focusProgress.value, [0, 1], [colors.neutral[300], colors.primary[600]]),
  }));

  return (
    <View className="w-full">
      {label ? <Text className="mb-xs text-sm font-medium text-neutral-800">{label}</Text> : null}
      <View className="relative w-full justify-center">
        <Animated.View
          style={[
            { borderWidth: isFocused ? 1.5 : 1, borderRadius: radius.md },
            animatedBorderStyle,
          ]}
        >
          <TextInput
            ref={ref}
            placeholderTextColor={colors.neutral[400]}
            onFocus={handleFocus}
            onBlur={handleBlur}
            className={['w-full text-base text-neutral-900', className ?? ''].join(' ')}
            style={[
              { paddingHorizontal: 16, paddingVertical: 14 },
              leftIcon ? { paddingLeft: 56 } : null,
              rightElement ? { paddingRight: 44 } : null,
              style,
            ]}
            {...inputProps}
          />
        </Animated.View>
        {leftIcon ? (
          <View className="absolute left-sm z-10 h-9 w-9 items-center justify-center rounded-md bg-primary-50">
            {leftIcon}
          </View>
        ) : null}
        {rightElement ? (
          <View className="absolute right-0 h-full items-center justify-center pr-sm">
            {rightElement}
          </View>
        ) : null}
      </View>
      {error ? (
        <Text className="mt-xs text-sm text-danger-600">{error}</Text>
      ) : helperText ? (
        <Text className="mt-xs text-sm text-neutral-500">{helperText}</Text>
      ) : null}
    </View>
  );
});
