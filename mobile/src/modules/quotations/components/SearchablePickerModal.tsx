import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Input, Loader, Modal } from '@components/index';
import { colors } from '@theme/index';

export interface PickerOption {
  label: string;
  sublabel?: string;
  value: string;
}

export interface SearchablePickerModalProps {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selectedValue: string | undefined;
  isLoading?: boolean;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSelect: (value: string) => void;
  onClose: () => void;
}

/**
 * Single-select sheet for a server-loaded, potentially-large option list
 * (requirements/vendors/requirement-items in the quotation upload flow) —
 * `FilterPickerModal` (`modules/users/components`) is the closest existing
 * precedent but assumes a small, already-fetched option set with no
 * search box; this adds one since the requirement/vendor lists this
 * module picks from aren't bounded that way.
 */
export function SearchablePickerModal({
  visible,
  title,
  options,
  selectedValue,
  isLoading,
  searchValue,
  onSearchChange,
  onSelect,
  onClose,
}: SearchablePickerModalProps) {
  const [localSearch, setLocalSearch] = useState(searchValue);

  return (
    <Modal visible={visible} onClose={onClose} title={title}>
      <Input
        placeholder="Search…"
        value={localSearch}
        onChangeText={(value) => {
          setLocalSearch(value);
          onSearchChange(value);
        }}
        autoFocus
      />
      <View style={{ maxHeight: 340, marginTop: 12 }}>
        {isLoading ? (
          <Loader />
        ) : (
          <FlatList
            data={options}
            keyExtractor={(item) => item.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item.value === selectedValue;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item.value);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  className="flex-row items-center justify-between py-sm"
                >
                  <View className="flex-1 pr-sm">
                    <Text
                      className={[
                        'text-sm',
                        isSelected ? 'font-semibold text-primary-700' : 'text-neutral-800',
                      ].join(' ')}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {item.sublabel ? (
                      <Text className="text-xs text-neutral-500" numberOfLines={1}>
                        {item.sublabel}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? <Check size={16} color={colors.primary[600]} /> : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text className="py-md text-center text-sm text-neutral-500">No results</Text>
            }
          />
        )}
      </View>
    </Modal>
  );
}
