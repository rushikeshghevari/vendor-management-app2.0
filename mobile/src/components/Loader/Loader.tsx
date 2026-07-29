import { ActivityIndicator, View } from 'react-native';
import { colors } from '@theme/index';

export interface LoaderProps {
  size?: 'small' | 'large';
  fullscreen?: boolean;
}

/** Generic loading indicator; `fullscreen` centers it over the whole screen for suspense-style use. */
export function Loader({ size = 'large', fullscreen = false }: LoaderProps) {
  if (fullscreen) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size={size} color={colors.primary[600]} />
      </View>
    );
  }

  return <ActivityIndicator size={size} color={colors.primary[600]} />;
}
