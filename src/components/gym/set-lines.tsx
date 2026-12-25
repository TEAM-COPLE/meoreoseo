import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { estimateOneRm, formatWeight, isWorkingSet, setKindLabel, setLabel, trackingOf, type GymExercise } from '@/lib/gym';
import { RECORD_LABELS, type RecordHit } from '@/lib/gym-history';

import { RecordBadge } from './common';

/** 저장된 종목 하나의 세트들을 한 줄씩 보여 준다. */
export function SetLines({
  entry,
  records = [],
}: {
  entry: GymExercise;
  /** 이 종목으로 세운 최고 기록 */
  records?: readonly RecordHit[];
}) {
  const theme = useTheme();
  const tracking = trackingOf(entry);
  const unit = entry.unit ?? 'kg';
  const numbers = entry.sets.map(
    (_, index) => entry.sets.slice(0, index + 1).filter(isWorkingSet).length,
  );
  const day = records.filter((hit) => hit.setIndex === null);

  return (
    <View>
      {entry.sets.map((set, index) => {
        const working = isWorkingSet(set);
        const oneRm =
          tracking === 'weight' && working ? estimateOneRm(set.weight ?? 0, set.reps ?? 0) : null;
        const notes = [
          set.kind && working ? setKindLabel(set.kind) : null,
          set.rpe ? `RPE ${set.rpe}` : null,
          oneRm && (set.reps ?? 0) > 1
            ? `1RM 약 ${formatWeight(Math.round(oneRm * 10) / 10, unit)}`
            : null,
        ].filter(Boolean);
        const hits = records.filter((hit) => hit.setIndex === index);
        return (
          <View key={index} style={[styles.line, { borderTopColor: theme.border }]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.number}>
              {working ? `${numbers[index]}세트` : '워밍업'}
            </ThemedText>
            <View style={styles.body}>
              <ThemedText
                type="smallBold"
                themeColor={working ? 'text' : 'textSecondary'}
                style={styles.value}>
                {setLabel(set, tracking, unit)}
              </ThemedText>
              {hits.map((hit) => (
                <RecordBadge key={hit.kind} label={RECORD_LABELS[hit.kind]} />
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
              {notes.join(' · ')}
            </ThemedText>
          </View>
        );
      })}
      {day.length > 0 ? (
        <View style={styles.day}>
          {day.map((hit) => (
            <RecordBadge key={hit.kind} label={RECORD_LABELS[hit.kind]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  number: {
    width: 44,
    fontSize: 12,
  },
  body: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  value: {
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'right',
    flexShrink: 1,
  },
  day: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 6,
  },
});
