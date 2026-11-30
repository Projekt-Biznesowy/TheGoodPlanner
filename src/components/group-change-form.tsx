import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, FilterChip, FormError, SegmentedControl, TextField } from '@/components/ui';
import { font, Type } from '@/constants/theme';
import {
  canSendRequest,
  kindOptions,
  newGroupLabel,
  normalizeReason,
  optionLabel,
  REASON_MAX_LENGTH,
  sendErrorMessage,
} from '@/data/group-changes';
import type { GroupChoice } from '@/data/groups';
import { useTheme } from '@/hooks/use-theme';
import type { ChangeableKind, GroupChangesError, MyGroups, SendRequestInput } from '@/services/group-changes';

interface GroupChangeFormProps {
  choice: GroupChoice;
  options: MyGroups['options'];
  hasStarosta: boolean;
  sending: boolean;
  onSend: (input: SendRequestInput) => Promise<GroupChangesError | null>;
}

/** "ZMIANA GRUPY" form from StudentGrupy.dc.html: which subgroup, the new one and an optional reason. */
export function GroupChangeForm({ choice, options, hasStarosta, sending, onSend }: GroupChangeFormProps) {
  const theme = useTheme();
  const [kind, setKind] = useState<ChangeableKind>('lab');
  const [toGroup, setToGroup] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selectKind = (next: ChangeableKind) => {
    setKind(next);
    setToGroup(null);
    setError(null);
  };

  const submit = async () => {
    if (!toGroup) {
      return;
    }
    const failure = await onSend({ kind, toGroup, reason: normalizeReason(reason) });
    if (failure) {
      setError(sendErrorMessage(failure));
      return;
    }
    setToGroup(null);
    setReason('');
    setError(null);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <SegmentedControl
        label="Którą grupę zmieniasz"
        options={kindOptions(choice)}
        value={kind}
        onChange={selectKind}
      />

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>{newGroupLabel(kind)}</Text>
        <View style={styles.chips}>
          {options[kind].map((option) => (
            <FilterChip
              key={option.code}
              label={optionLabel(option)}
              selected={toGroup === option.code}
              onPress={() => {
                setToGroup(option.code);
                setError(null);
              }}
            />
          ))}
        </View>
      </View>

      <TextField
        label="Powód (opcjonalnie)"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={REASON_MAX_LENGTH}
      />

      {error ? <FormError message={error} /> : null}

      {hasStarosta ? (
        <Button
          label="Wyślij prośbę do starosty"
          icon="send"
          onPress={submit}
          loading={sending}
          disabled={!canSendRequest({ toGroup, sending, hasStarosta })}
        />
      ) : (
        <Text style={[Type.small, { color: theme.textSecondary }]}>
          Twoja grupa nie ma jeszcze starosty. Prośbę wyślesz, gdy administrator go wyznaczy.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 16,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    ...font(600),
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
