import { Ellipsis, Pin, Play, Plus, Square, Timer, TrendingUp, X } from 'lucide-react-native';
import { memo, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextStyle } from 'react-native';

import { ProgressBar, useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { agoText, formatClock, formatWeight, parseClock, type GymSet, type SetField } from '@/lib/gym';
import {
  columnsOf,
  hintSets,
  readSet,
  suggestedWeight,
  type DraftExercise,
} from '@/lib/gym-draft';
import { equipmentLabel, isMuscle, MUSCLE_LABELS, type ExerciseInfo } from '@/lib/gym-exercises';
import {
  alignSets,
  findRecords,
  type Bests,
  type ExerciseSession,
  type RecordKind,
} from '@/lib/gym-history';
import type { Stopwatch } from '@/lib/gym-store';
import { vibrateTimer } from '@/lib/timer-haptics';

import { GroupBadge, IconButton, useGroupColor } from './common';
import type { CellField, EditorActions, EditorMode } from './editor-types';
import { SetHeader, setNumbers, SetRow } from './set-row';

type Props = {
  entry: DraftExercise;
  mode: EditorMode;
  /** 종목 사전에서 찾은 정보. 지운 "직접 만든 종목"이면 null */
  info: ExerciseInfo | null;
  /** 지난번에 이 종목을 한 기록 */
  previous: ExerciseSession | null;
  bests: Bests | undefined;
  /** 슈퍼세트 묶음 번호 */
  group: number | null;
  /** 늘 보이게 적어 둔 메모 */
  pinnedMemo: string | undefined;
  showRpe: boolean;
  /** 루틴으로 하는 운동이라 세트마다 목표가 있는지. 이때만 무게를 올려 보라고 권한다 */
  planned: boolean;
  today: string;
  /** 전용 숫자판을 쓰는 화면인지 */
  pad: boolean;
  /** 이 종목에서 지금 적는 칸 */
  activeSet: string | null;
  activeField: CellField | null;
  missingSet: string | null;
  missingField: SetField | null;
  /** 이 종목에서 버티는 시간을 재는 중이면 */
  stopwatch: Stopwatch | null;
  actions: EditorActions;
};

/** 웹의 여러 줄 칸은 높이가 정해져 있어서, 적은 만큼만 커지게 한다. 앱은 원래 그렇다. */
const growWithText = { fieldSizing: 'content', resize: 'none' } as unknown as TextStyle;

/** 종목 하나: 이름·메모·세트 표. 다른 종목을 고칠 때 다시 그리지 않도록 memo 로 감싼다. */
export const ExerciseCard = memo(function ExerciseCard({
  entry,
  mode,
  info,
  previous,
  bests,
  group,
  pinnedMemo,
  showRpe,
  planned,
  today,
  pad,
  activeSet,
  activeField,
  missingSet,
  missingField,
  stopwatch,
  actions,
}: Props) {
  const theme = useTheme();
  const groupColor = useGroupColor(group);
  const isRoutine = mode === 'routine';
  const columns = columnsOf(entry.tracking, isRoutine);
  const rpeColumn = showRpe && !isRoutine;
  const hints = isRoutine ? [] : hintSets(entry, previous);
  const lastSets = alignSets(
    previous?.entry.sets ?? [],
    entry.sets.map((set) => set.kind),
  );
  const numbers = setNumbers(entry.sets);
  const records = mode === 'live' ? recordsOf(entry, bests) : NO_RECORDS;
  const raise = planned ? suggestedWeight(entry, previous, info) : null;
  const canRaise =
    raise !== null &&
    entry.sets.some((set) => !set.done && set.kind !== 'warmup' && set.weight === '');
  const muscle = info?.muscle ?? (isMuscle(entry.muscle) ? entry.muscle : null);
  const timed = entry.tracking === 'time' || entry.tracking === 'weight-time';

  const facts = [
    muscle ? MUSCLE_LABELS[muscle] : null,
    info ? equipmentLabel(info.equipment) : null,
    isRoutine ? null : previous ? `지난번 ${agoText(previous.date, today)}` : '처음 하는 종목',
  ].filter(Boolean);

  return (
    <View onLayout={(event) => actions.layout(entry.key, event.nativeEvent.layout.y)}>
      <Card
        style={[styles.card, groupColor ? { borderLeftWidth: 4, borderLeftColor: groupColor } : null]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${entry.name} 지난 기록과 방법 보기`}
            onPress={() => actions.openExercise(entry.exercise)}
            style={({ pressed }) => [styles.headerText, { opacity: pressed ? 0.6 : 1 }]}>
            {group ? <GroupBadge group={group} /> : null}
            <ThemedText style={styles.name}>{entry.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
              {facts.join(' · ')}
            </ThemedText>
          </Pressable>
          {mode === 'live' || isRoutine ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`쉬는 시간 ${entry.rest > 0 ? formatClock(entry.rest) : '없음'}. 바꾸기`}
              onPress={() => actions.restMenu(entry.key)}
              style={({ pressed }) => [
                styles.restButton,
                { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 },
              ]}>
              <Timer size={14} color={theme.textSecondary} strokeWidth={2} />
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.restText}>
                {entry.rest > 0 ? formatClock(entry.rest) : '끔'}
              </ThemedText>
            </Pressable>
          ) : null}
          <IconButton
            icon={Ellipsis}
            label={`${entry.name} 메뉴`}
            onPress={() => actions.exerciseMenu(entry.key)}
          />
        </View>

        {pinnedMemo ? (
          <View style={styles.pinned}>
            <Pin size={12} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="small" style={styles.pinnedText}>
              {pinnedMemo}
            </ThemedText>
          </View>
        ) : null}

        {isRoutine ? null : (
          <TextInput
            accessibilityLabel={`${entry.name} 메모`}
            value={entry.memo}
            onChangeText={(text) => actions.memo(entry.key, text)}
            placeholder="메모"
            placeholderTextColor={`${theme.textSecondary}99`}
            multiline
            rows={Platform.OS === 'web' ? 1 : undefined}
            maxLength={300}
            style={[styles.memo, { color: theme.text }, Platform.OS === 'web' && growWithText]}
          />
        )}

        {canRaise ? (
          <View style={[styles.raise, { backgroundColor: theme.tintSoft }]}>
            <TrendingUp size={15} color={theme.success} strokeWidth={2.2} />
            <ThemedText type="small" style={styles.raiseText}>
              지난번에 목표를 다 채웠어요. {entry.tracking === 'bodyweight' ? '+' : ''}
              {formatWeight(raise, entry.unit)}에 도전해 볼까요?
            </ThemedText>
            <Button label="넣기" size="small" onPress={() => actions.raise(entry.key, raise)} />
          </View>
        ) : null}

        <View>
          <SetHeader
            columns={columns}
            tracking={entry.tracking}
            unit={entry.unit}
            showRpe={rpeColumn}
            isRoutine={isRoutine}
          />
          {entry.sets.map((set, index) => (
            <SetRow
              key={set.key}
              exerciseKey={entry.key}
              set={set}
              number={numbers[index]}
              columns={columns}
              tracking={entry.tracking}
              unit={entry.unit}
              hint={hints[index] ?? NO_HINT}
              previous={lastSets[index]}
              mode={mode}
              showRpe={rpeColumn}
              activeField={activeSet === set.key ? activeField : null}
              missingField={missingSet === set.key ? missingField : null}
              pad={pad}
              records={records.get(set.key) ?? NO_KINDS}
              actions={actions}
            />
          ))}
        </View>

        {timed && mode === 'live' ? (
          <StopwatchRow entry={entry} hints={hints} running={stopwatch} actions={actions} />
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${entry.name} 세트 추가`}
          onPress={() => actions.addSet(entry.key)}
          style={({ pressed }) => [
            styles.addSet,
            { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 },
          ]}>
          <Plus size={14} color={theme.text} strokeWidth={2.2} />
          <ThemedText type="smallBold" style={styles.addSetText}>
            세트 추가
          </ThemedText>
        </Pressable>
      </Card>
    </View>
  );
});

const NO_HINT: GymSet = {};
const NO_KINDS: readonly RecordKind[] = [];
const NO_RECORDS: ReadonlyMap<string, RecordKind[]> = new Map();

/** 방금 끝낸 세트 중에 최고 기록을 넘은 것 */
function recordsOf(
  entry: DraftExercise,
  bests: Bests | undefined,
): ReadonlyMap<string, RecordKind[]> {
  const done = entry.sets.filter((set) => set.done);
  if (!bests || done.length === 0) return NO_RECORDS;
  const hits = findRecords(
    {
      exercise: entry.exercise,
      name: entry.name,
      tracking: entry.tracking,
      sets: done.map((set) => readSet(set, entry)),
    },
    0,
    bests,
  );
  const result = new Map<string, RecordKind[]>();
  for (const { kind, setIndex } of hits) {
    if (setIndex === null) continue;
    const { key } = done[setIndex];
    result.set(key, [...(result.get(key) ?? []), kind]);
  }
  return result;
}

/** 플랭크처럼 버티는 종목의 시간 재기 */
function StopwatchRow({
  entry,
  hints,
  running,
  actions,
}: {
  entry: DraftExercise;
  hints: readonly GymSet[];
  running: Stopwatch | null;
  actions: EditorActions;
}) {
  const theme = useTheme();
  const now = useNow(running !== null, 200);
  const index = entry.sets.findIndex((set) =>
    running ? set.key === running.setKey : !set.done,
  );
  const set = entry.sets[index];
  const goal = set ? (parseClock(set.seconds) ?? hints[index]?.seconds ?? 0) : 0;
  const startedAt = running?.startedAt ?? null;

  // 목표 시간을 채우면 보지 않고도 알 수 있게 진동으로 알려 준다.
  useEffect(() => {
    if (startedAt === null || goal <= 0) return;
    const left = startedAt + goal * 1000 - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => vibrateTimer('complete'), left);
    return () => clearTimeout(timer);
  }, [startedAt, goal]);

  if (!set) return null;
  if (startedAt === null) {
    return (
      <Button
        label={`${set.kind === 'warmup' ? '워밍업' : `${setNumbers(entry.sets)[index]}세트`} 시간 재기`}
        size="small"
        variant="secondary"
        icon={(color) => <Play size={13} color={color} strokeWidth={2.2} />}
        onPress={() => actions.stopwatch(entry.key, set.key)}
      />
    );
  }
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  return (
    <View style={[styles.stopwatch, { backgroundColor: theme.tintSoft }]}>
      <View style={styles.stopwatchTop}>
        <ThemedText style={styles.stopwatchTime}>{formatClock(elapsed)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.stopwatchGoal}>
          {goal > 0 ? `목표 ${formatClock(goal)}` : '버티는 중'}
        </ThemedText>
        <IconButton icon={X} label="시간 재기 취소" onPress={() => actions.stopwatch(entry.key, null)} />
        <Button
          label="멈추고 기록"
          size="small"
          icon={(color) => <Square size={12} color={color} fill={color} />}
          onPress={() => actions.stopAndSave(entry.key, set.key, Math.max(1, elapsed))}
        />
      </View>
      {goal > 0 ? <ProgressBar ratio={elapsed / goal} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 4,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  restButton: {
    height: 34,
    paddingHorizontal: 9,
    borderRadius: Radius.small + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  restText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pinned: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  pinnedText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  memo: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
    paddingVertical: 2,
    minHeight: 24,
  },
  raise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 6,
    borderRadius: Radius.small + 2,
  },
  raiseText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  addSet: {
    height: 36,
    borderRadius: Radius.small + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addSetText: {
    fontSize: 13,
  },
  stopwatch: {
    borderRadius: Radius.small + 2,
    padding: 10,
    gap: 8,
  },
  stopwatchTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stopwatchTime: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  stopwatchGoal: {
    flex: 1,
  },
});
