import { Image, Text, View } from 'react-native';

export interface AvatarProps {
  firstName: string;
  photoUrl?: string | null;
  size?: number;
}

/**
 * Circular identity avatar shared by `AppHeader` and `ProfileMenu`. Shows
 * `photoUrl` when the user has one; no user record currently carries a
 * photo, so this always falls back to the first letter of their first
 * name today, per the Final Navigation Architecture spec's avatar example.
 */
export function Avatar({ firstName, photoUrl, size = 40 }: AvatarProps) {
  const dimensionStyle = { height: size, width: size, borderRadius: size / 2 };

  if (photoUrl) {
    return <Image source={{ uri: photoUrl }} style={dimensionStyle} />;
  }

  return (
    <View className="items-center justify-center bg-primary-600" style={dimensionStyle}>
      <Text className="font-bold text-white" style={{ fontSize: size * 0.42 }}>
        {firstName.charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}
