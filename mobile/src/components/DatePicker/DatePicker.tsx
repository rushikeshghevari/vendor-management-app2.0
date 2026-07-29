import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { CalendarDays, X } from 'lucide-react-native';
import { colors, radius } from '@theme/index';
import { formatDateDMY, parseIsoDateLocal, toIsoDateLocal } from '@utils/index';
import { Button } from '../Button';
import { Modal } from '../Modal';

export interface DatePickerProps {
  label?: string;
  /** `YYYY-MM-DD` (or full ISO) — the same shape the backend stores and every other date in this app already round-trips as JSON. `null`/`undefined` means unset. */
  value: string | null | undefined;
  /** Always called with a `YYYY-MM-DD` string (or `null` if cleared) — never a `Date`, so callers never need their own ISO conversion. */
  onChange: (value: string | null) => void;
  placeholder?: string;
  error?: string;
  helperText?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
  /** Shows a small clear ("×") action once a date is set — only for genuinely optional fields (e.g. "Valid until"); required-looking fields default to not offering it. */
  clearable?: boolean;
}

/**
 * The one reusable date input for the whole app — every screen with a
 * date field (Required Date, Quotation Date, Valid Until, document
 * Expiry Date, and any future one) renders this instead of a free-text
 * `Input`. Tapping it always opens the platform's own native calendar:
 * Android's imperative `DateTimePickerAndroid.open()` dialog, or an
 * inline calendar sheet on iOS (native `display="inline"` has no
 * standalone "open" call the way Android does, so it's rendered inside
 * this component's own `Modal` with explicit Cancel/Done — dismissing by
 * tapping outside would otherwise silently commit whatever the spinner
 * last scrolled to).
 *
 * Dates never round-trip through `Date`'s own ISO (UTC) serialization —
 * see `parseIsoDateLocal`/`toIsoDateLocal` — so the calendar date shown
 * and stored matches the device's local timezone, not UTC.
 */
export function DatePicker({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  error,
  helperText,
  minimumDate,
  maximumDate,
  disabled = false,
  clearable = false,
}: DatePickerProps) {
  const [isIosPickerOpen, setIsIosPickerOpen] = useState(false);
  const [draftDate, setDraftDate] = useState<Date>(() => (value ? parseIsoDateLocal(value) : new Date()));

  const selectedDate = value ? parseIsoDateLocal(value) : null;

  const openPicker = () => {
    if (disabled) return;
    const current = value ? parseIsoDateLocal(value) : new Date();

    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        display: 'default',
        minimumDate,
        maximumDate,
        onChange: (event: DateTimePickerEvent, selected?: Date) => {
          if (event.type === 'set' && selected) {
            onChange(toIsoDateLocal(selected));
          }
        },
      });
      return;
    }

    setDraftDate(current);
    setIsIosPickerOpen(true);
  };

  const confirmIosSelection = () => {
    onChange(toIsoDateLocal(draftDate));
    setIsIosPickerOpen(false);
  };

  return (
    <View className="w-full">
      {label ? <Text className="mb-xs text-sm font-medium text-neutral-800">{label}</Text> : null}

      <Pressable
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={label ?? placeholder}
        accessibilityState={{ disabled }}
        disabled={disabled}
        className={disabled ? 'opacity-50' : ''}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: error ? colors.danger[500] : colors.neutral[300],
          backgroundColor: colors.white,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <View className="flex-row items-center">
          <CalendarDays size={18} color={colors.neutral[400]} />
          <Text className={['ml-sm text-base', selectedDate ? 'text-neutral-900' : 'text-neutral-400'].join(' ')}>
            {selectedDate && value ? formatDateDMY(value) : placeholder}
          </Text>
        </View>
        {clearable && selectedDate ? (
          <Pressable onPress={() => onChange(null)} accessibilityRole="button" accessibilityLabel="Clear date" hitSlop={8}>
            <X size={16} color={colors.neutral[400]} />
          </Pressable>
        ) : null}
      </Pressable>

      {error ? (
        <Text className="mt-xs text-sm text-danger-600">{error}</Text>
      ) : helperText ? (
        <Text className="mt-xs text-sm text-neutral-500">{helperText}</Text>
      ) : null}

      {Platform.OS !== 'android' ? (
        <Modal visible={isIosPickerOpen} onClose={() => setIsIosPickerOpen(false)} title={label ?? 'Select date'}>
          <DateTimePicker
            value={draftDate}
            mode="date"
            display="inline"
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onChange={(_event: DateTimePickerEvent, selected?: Date) => {
              if (selected) setDraftDate(selected);
            }}
          />
          <View className="mt-md flex-row gap-x-sm">
            <View className="flex-1">
              <Button label="Cancel" variant="secondary" onPress={() => setIsIosPickerOpen(false)} fullWidth />
            </View>
            <View className="flex-1">
              <Button label="Done" onPress={confirmIosSelection} fullWidth />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}
