import { View, type ViewProps } from 'react-native';
import { shadows, type ShadowToken } from '@theme/index';

export interface CardProps extends ViewProps {
  shadow?: ShadowToken;
  padded?: boolean;
}

/** Generic surface container — the base for list rows, summary tiles, form sections, etc. */
export function Card({
  shadow = 'sm',
  padded = true,
  style,
  className,
  children,
  ...viewProps
}: CardProps) {
  return (
    <View
      className={[
        'rounded-lg border border-neutral-200 bg-white',
        padded ? 'p-md' : '',
        className ?? '',
      ].join(' ')}
      style={[shadows[shadow], style]}
      {...viewProps}
    >
      {children}
    </View>
  );
}
