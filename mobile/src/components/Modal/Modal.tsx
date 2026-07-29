import type { ReactNode } from 'react';
import { Modal as RNModal, Pressable, Text, View } from 'react-native';

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Generic centered modal with a backdrop and optional title/close button. */
export function Modal({ visible, onClose, title, children }: ModalProps) {
  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/50 p-lg" onPress={onClose}>
        <Pressable
          className="w-full max-w-md rounded-lg bg-white p-lg"
          onPress={(e) => e.stopPropagation()}
        >
          {title ? (
            <View className="mb-md flex-row items-center justify-between">
              <Text className="text-lg font-semibold text-neutral-900">{title}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={8}
              >
                <Text className="text-xl text-neutral-500">×</Text>
              </Pressable>
            </View>
          ) : null}
          {children}
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
