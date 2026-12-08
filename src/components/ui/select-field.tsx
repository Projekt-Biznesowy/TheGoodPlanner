import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface SelectOption<T> {
  value: T;
  label: string;
}

interface SelectFieldProps<T> {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Highlights the field, e.g. a filter that narrows the results. */
  active?: boolean;
}

/**
 * Select field styled like Figma "Elementy UI · Pola formularza" (48 high, 12 radius).
 * Opens a sheet with the options, so it behaves the same on phones and on the web.
 */
export function SelectField<T>({ label, value, options, onChange, active = false }: SelectFieldProps<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        onPress={() => setOpen(true)}
        style={[
          styles.field,
          active
            ? { borderColor: theme.primary, backgroundColor: theme.primarySoft }
            : { borderColor: theme.border, backgroundColor: theme.surface },
        ]}>
        <Text numberOfLines={1} style={[styles.value, { color: theme.text }]}>
          {current?.label}
        </Text>
        <Icon name="down" size={18} color={theme.textSecondary} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: theme.backdrop }]}>
          <Pressable accessibilityLabel="Zamknij" style={styles.dismiss} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
            <Text style={[Type.h3, { color: theme.text }]}>{label}</Text>
            <ScrollView contentContainerStyle={styles.list}>
              {options.map((option) => {
                const selected = option.value === value;
                return (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    style={[
                      styles.option,
                      {
                        backgroundColor: selected ? theme.primarySoft : theme.backgroundElement,
                        borderColor: selected ? theme.primary : 'transparent',
                      },
                    ]}>
                    <Text style={[styles.optionText, { color: selected ? theme.primaryInk : theme.text }]}>
                      {option.label}
                    </Text>
                    {selected ? <Icon name="check" size={20} color={theme.primaryInk} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 6,
    flex: 1,
  },
  label: {
    fontSize: 13,
    ...font(700),
  },
  field: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: {
    flex: 1,
    fontSize: 15,
    ...font(400),
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismiss: {
    flex: 1,
  },
  sheet: {
    maxHeight: '70%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 34,
    gap: 8,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 8,
  },
  list: {
    gap: 8,
  },
  option: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    ...font(600),
  },
});
