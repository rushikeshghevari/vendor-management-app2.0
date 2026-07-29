import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Modal } from '@components/index';
import { colors } from '@theme/index';

export interface FilterOption {
  label: string;
  value: string | undefined;
}

export interface FilterPickerModalProps {
  visible: boolean;
  title: string;
  options: FilterOption[];
  selectedValue: string | undefined;
  onSelect: (value: string | undefined) => void;
  onClose: () => void;
}

/** Generic single-select filter sheet — used for the Users list's Department/Role filters, where the option set is fetched, not a fixed handful like Status. */
export function FilterPickerModal({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
}: FilterPickerModalProps) {
  return (
    <Modal visible={visible} onClose={onClose} title={title}>
      <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
        {options.map((option) => {
          const isSelected = option.value === selectedValue;
          return (
            <Pressable
              key={option.label}
              onPress={() => {
                onSelect(option.value);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              className="flex-row items-center justify-between py-sm"
            >
              <Text
                className={[
                  'text-sm',
                  isSelected ? 'font-semibold text-primary-700' : 'text-neutral-700',
                ].join(' ')}
              >
                {option.label}
              </Text>
              {isSelected ? (
                <Check size={16} color={colors.primary[600]} />
              ) : (
                <View className="w-4" />
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </Modal>
  );
}
