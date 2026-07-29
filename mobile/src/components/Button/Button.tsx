import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';
import { colors } from '@theme/index';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const containerVariantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 active:bg-primary-700',
  secondary: 'bg-neutral-100 active:bg-neutral-200',
  outline: 'bg-transparent border border-neutral-300 active:bg-neutral-50',
  ghost: 'bg-transparent active:bg-neutral-100',
  danger: 'bg-danger-600 active:bg-danger-700',
};

const labelVariantClasses: Record<ButtonVariant, string> = {
  primary: 'text-white',
  secondary: 'text-neutral-900',
  outline: 'text-neutral-900',
  ghost: 'text-neutral-900',
  danger: 'text-white',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-md py-xs',
  md: 'px-lg py-sm',
  lg: 'px-xl py-md',
};

const labelSizeClasses: Record<ButtonSize, string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
};

const spinnerColor: Record<ButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.neutral[900],
  outline: colors.neutral[900],
  ghost: colors.neutral[900],
  danger: colors.white,
};

/** Generic, themed button. Feature modules compose this rather than styling their own. */
export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className,
  ...pressableProps
}: ButtonProps & { className?: string }) {
  const isDisabled = disabled ?? loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      className={[
        'flex-row items-center justify-center rounded-md',
        containerVariantClasses[variant],
        sizeClasses[size],
        fullWidth ? 'w-full' : '',
        isDisabled ? 'opacity-50' : '',
        className ?? '',
      ].join(' ')}
      {...pressableProps}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor[variant]} />
      ) : (
        <Text
          className={['font-semibold', labelSizeClasses[size], labelVariantClasses[variant]].join(
            ' ',
          )}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
