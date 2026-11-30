import { StyleSheet, Text, View } from 'react-native';

import { Button, FormError, StatusBadge } from '@/components/ui';
import { font, Type } from '@/constants/theme';
import {
  changeLabel,
  formatRequestDate,
  pendingNote,
  requestStatusLabel,
  requestStatusTone,
} from '@/data/group-changes';
import { useTheme } from '@/hooks/use-theme';
import type { GroupChangeRequest } from '@/services/group-changes';

interface PendingRequestCardProps {
  request: GroupChangeRequest;
  onCancel: () => void;
  cancelling: boolean;
  /** Message after a failed cancel, shown above the button. */
  error: string | null;
}

/** The open request shown instead of the form (StudentGrupy.dc.html, state "wyslana"). */
export function PendingRequestCard({ request, onCancel, cancelling, error }: PendingRequestCardProps) {
  const theme = useTheme();

  return (
    <View style={[styles.card, styles.pending, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: theme.text }]}>{changeLabel(request)}</Text>
        <StatusBadge label={requestStatusLabel(request.status)} tone={requestStatusTone(request.status)} />
      </View>
      <Text style={[Type.small, { color: theme.textSecondary }]}>{pendingNote(request)}</Text>
      {error ? <FormError message={error} /> : null}
      <Button label="Anuluj prośbę" variant="secondary" onPress={onCancel} loading={cancelling} disabled={cancelling} />
    </View>
  );
}

/** Earlier requests with the starosta's decision, newest first. */
export function RequestHistory({ requests }: { requests: GroupChangeRequest[] }) {
  const theme = useTheme();

  if (requests.length === 0) {
    return null;
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {requests.map((request, index) => (
        <View
          key={request.id}
          style={[styles.historyRow, index > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <View style={styles.historyTexts}>
            <Text style={[styles.historyTitle, { color: theme.text }]}>{changeLabel(request)}</Text>
            <Text style={[Type.small, { color: theme.textSecondary }]}>
              {formatRequestDate(request.decidedAt ?? request.createdAt)}
            </Text>
          </View>
          <StatusBadge label={requestStatusLabel(request.status)} tone={requestStatusTone(request.status)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pending: {
    borderWidth: 1.5,
    padding: 14,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 16,
    ...font(700),
  },
  historyRow: {
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  historyTexts: {
    flex: 1,
    gap: 2,
  },
  historyTitle: {
    fontSize: 15,
    ...font(600),
  },
});
