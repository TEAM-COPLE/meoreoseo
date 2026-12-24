import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { FormModal } from '@/components/ui/form-modal';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { useDeleteWorkout, useSaveWorkout, type WorkoutValues } from '@/hooks/use-workouts';
import { todayISO } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import {
  activitiesOf,
  activityOf,
  CATEGORY_OPTIONS,
  CUSTOM_ACTIVITY,
  effectiveMinutes,
  formatKcal,
  INTENSITY_OPTIONS,
  parseNumber,
  workoutCalories,
  type Workout,
  type WorkoutCategory,
  type WorkoutIntensity,
  type WorkoutSet,
} from '@/lib/workouts';

const MAX_SETS = 30;

/** 입력 중인 세트 한 줄. 다 쓰기 전에는 숫자가 아닐 수 있어서 글자로 들고 있는다. */
type SetDraft = { key: number; weight: string; reps: string };

const textOf = (value: number | null | undefined) => (value == null ? '' : String(value));

function draftsOf(workout: Workout | null): SetDraft[] {
  if (!workout || workout.sets.length === 0) return [{ key: 0, weight: '', reps: '' }];
  return workout.sets.map((set, key) => ({
    key,
    weight: textOf(set.weight),
    reps: String(set.reps),
  }));
}

type Props = {
  /** 고칠 기록. 새로 적을 때는 null */
  workout: Workout | null;
  /** 새 기록의 날짜 */
  date: string;
  /** 지금 몸무게(kg). 신체 정보를 적지 않았으면 null */
  bodyWeight: number | null;
  onClose: () => void;
};

/** 운동 기록 추가·수정 양식 */
export function WorkoutForm({ workout, date, bodyWeight, onClose }: Props) {
  const save = useSaveWorkout();
  const remove = useDeleteWorkout();
  const [day, setDay] = useState(workout?.workout_date ?? date);
  const [category, setCategory] = useState<WorkoutCategory>(workout?.category ?? 'strength');
  const [activity, setActivity] = useState(workout?.activity ?? 'gym');
  const [customTitle, setCustomTitle] = useState(
    workout && !activityOf(workout.activity) ? workout.title : '',
  );
  const [sets, setSets] = useState<SetDraft[]>(() => draftsOf(workout));
  const [minutes, setMinutes] = useState(textOf(workout?.duration_minutes));
  const [distance, setDistance] = useState(textOf(workout?.distance_km));
  const [intensity, setIntensity] = useState<WorkoutIntensity>(workout?.intensity ?? 'moderate');
  const [calories, setCalories] = useState(textOf(workout?.calories));
  const [memo, setMemo] = useState(workout?.memo ?? '');
  const [error, setError] = useState<string | null>(null);

  const isStrength = category === 'strength';
  const isCustom = !activityOf(activity);
  const activityOptions = [
    ...activitiesOf(category).map((a) => ({ value: a.key, label: a.label })),
    { value: CUSTOM_ACTIVITY, label: '직접 쓰기' },
  ];

  function changeCategory(next: WorkoutCategory) {
    if (next === category) return;
    setCategory(next);
    setActivity(activitiesOf(next)[0]?.key ?? CUSTOM_ACTIVITY);
    setError(null);
  }

  /** 입력한 글자들을 저장할 값으로 바꾼다. 잘못된 칸이 있으면 안내 문장을 돌려준다. */
  function readValues(): { values: WorkoutValues } | { problem: string } {
    const title = isCustom ? customTitle.trim() : (activityOf(activity)?.label ?? '');
    if (!title) return { problem: '운동 이름을 적어 주세요.' };
    if (day > todayISO()) return { problem: '아직 오지 않은 날에는 기록할 수 없어요.' };

    const parsedSets: WorkoutSet[] = [];
    if (isStrength) {
      for (const [index, draft] of sets.entries()) {
        if (!draft.weight.trim() && !draft.reps.trim()) continue;
        const weight = parseNumber(draft.weight, 0, 1000);
        const reps = parseNumber(draft.reps, 1, 1000);
        if (weight === undefined) {
          return { problem: `${index + 1}세트 무게를 0~1000 사이 숫자로 적어 주세요.` };
        }
        if (!reps || !Number.isInteger(reps)) {
          return { problem: `${index + 1}세트 횟수를 1~1000 사이 숫자로 적어 주세요.` };
        }
        parsedSets.push({ weight: weight || null, reps });
      }
    }

    const duration = parseNumber(minutes, 1, 1440);
    if (duration === undefined || (duration !== null && !Number.isInteger(duration))) {
      return { problem: '운동 시간은 1~1440분 사이 숫자로 적어 주세요.' };
    }
    if (duration === null && parsedSets.length === 0) {
      return {
        problem: isStrength ? '세트나 운동 시간 중 하나는 적어 주세요.' : '운동 시간을 적어 주세요.',
      };
    }

    const km = category === 'cardio' ? parseNumber(distance, 0.01, 1000) : null;
    if (km === undefined) return { problem: '거리는 0.01~1000km 사이 숫자로 적어 주세요.' };

    const kcal = parseNumber(calories, 0, 20000);
    if (kcal === undefined) return { problem: '칼로리는 0~20000 사이 숫자로 적어 주세요.' };

    return {
      values: {
        workout_date: day,
        category,
        activity,
        title,
        intensity,
        duration_minutes: duration,
        distance_km: km === null ? null : Math.round(km * 100) / 100,
        sets: parsedSets,
        weight_kg: workout?.weight_kg ?? bodyWeight,
        calories: kcal === null ? null : Math.round(kcal),
        memo: memo.trim() || null,
      },
    };
  }

  // 적는 동안 예상 칼로리를 바로 보여 준다. 아직 덜 적었으면 보여 주지 않는다.
  const current = readValues();
  const values = 'values' in current ? current.values : null;
  const estimate = values ? workoutCalories({ ...values, calories: null }, bodyWeight) : null;
  const guessedMinutes =
    values && values.duration_minutes === null ? effectiveMinutes(values) : null;

  async function submit() {
    const result = readValues();
    if ('problem' in result) {
      setError(result.problem);
      return;
    }
    try {
      await save.mutateAsync({ id: workout?.id, values: result.values });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteWorkout() {
    if (
      !workout ||
      !(await confirm({
        title: '운동 기록을 삭제할까요?',
        message: `'${workout.title}' 기록이 삭제됩니다.`,
        confirmLabel: '삭제',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync(workout.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={workout ? '운동 기록 수정' : '운동 기록'}
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || remove.isPending}
      onDelete={workout ? deleteWorkout : undefined}
      error={error}>
      <Segmented options={CATEGORY_OPTIONS} value={category} onChange={changeCategory} />

      <Segmented
        label="운동"
        options={activityOptions}
        value={isCustom ? CUSTOM_ACTIVITY : activity}
        onChange={(next) => {
          setActivity(next);
          setError(null);
        }}
      />
      {isCustom ? (
        <TextField
          label="운동 이름"
          value={customTitle}
          onChangeText={(text) => {
            setCustomTitle(text);
            setError(null);
          }}
          placeholder="예: 스쿼시, 케틀벨 스윙"
          maxLength={60}
        />
      ) : null}

      {isStrength ? (
        <SetEditor
          sets={sets}
          onChange={(next) => {
            setSets(next);
            setError(null);
          }}
        />
      ) : null}

      <View style={styles.pair}>
        <View style={styles.pairItem}>
          <TextField
            label={isStrength ? '시간(분, 선택)' : '시간(분)'}
            value={minutes}
            onChangeText={(text) => {
              setMinutes(text);
              setError(null);
            }}
            placeholder="예: 30"
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
        {category === 'cardio' ? (
          <View style={styles.pairItem}>
            <TextField
              label="거리(km, 선택)"
              value={distance}
              onChangeText={(text) => {
                setDistance(text);
                setError(null);
              }}
              placeholder="예: 5"
              keyboardType="decimal-pad"
              maxLength={7}
            />
          </View>
        ) : null}
      </View>

      <Segmented
        label="얼마나 힘들었나요?"
        options={INTENSITY_OPTIONS}
        value={intensity}
        onChange={setIntensity}
      />

      <DateField
        label="날짜"
        value={day}
        onChange={(next) => {
          if (next) setDay(next);
          setError(null);
        }}
      />

      <View style={styles.field}>
        <TextField
          label="칼로리(kcal, 워치 값이 있으면)"
          value={calories}
          onChangeText={(text) => {
            setCalories(text);
            setError(null);
          }}
          placeholder={estimate !== null ? `비워 두면 약 ${estimate}` : '비워 두면 자동 계산'}
          keyboardType="number-pad"
          maxLength={5}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {estimate !== null
            ? `예상 소모 칼로리 약 ${formatKcal(estimate)}${
                guessedMinutes ? ` (세트당 3분, 약 ${guessedMinutes}분으로 계산)` : ''
              }`
            : bodyWeight === null && !workout?.weight_kg
              ? '신체 정보에 몸무게를 적으면 칼로리를 자동으로 계산해요.'
              : '운동 내용을 적으면 칼로리를 자동으로 계산해요.'}
        </ThemedText>
      </View>

      <TextField
        label="메모(선택)"
        value={memo}
        onChangeText={setMemo}
        placeholder="예: 컨디션 좋았음"
        maxLength={500}
        multiline
        minHeight={64}
      />
    </FormModal>
  );
}

/** 세트마다 무게와 횟수를 적는 표 */
function SetEditor({
  sets,
  onChange,
}: {
  sets: SetDraft[];
  onChange: (next: SetDraft[]) => void;
}) {
  const theme = useTheme();

  function edit(key: number, patch: Partial<SetDraft>) {
    onChange(sets.map((set) => (set.key === key ? { ...set, ...patch } : set)));
  }

  function add() {
    // 보통 같은 무게로 이어서 하므로 바로 앞 세트를 그대로 복사해 준다.
    const last = sets[sets.length - 1];
    const key = sets.reduce((max, set) => Math.max(max, set.key), -1) + 1;
    onChange([...sets, { key, weight: last?.weight ?? '', reps: last?.reps ?? '' }]);
  }

  return (
    <View style={styles.field}>
      <View style={styles.setRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.setNumber}>
          세트
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.setCell}>
          무게(kg)
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.setCell}>
          횟수
        </ThemedText>
        <View style={styles.setRemove} />
      </View>
      {sets.map((set, index) => (
        <View key={set.key} style={styles.setRow}>
          <ThemedText type="smallBold" style={styles.setNumber}>
            {index + 1}
          </ThemedText>
          <SetInput
            label={`${index + 1}세트 무게`}
            value={set.weight}
            placeholder="맨몸"
            decimal
            onChange={(weight) => edit(set.key, { weight })}
          />
          <SetInput
            label={`${index + 1}세트 횟수`}
            value={set.reps}
            placeholder="10"
            onChange={(reps) => edit(set.key, { reps })}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${index + 1}세트 지우기`}
            hitSlop={8}
            disabled={sets.length === 1}
            onPress={() => onChange(sets.filter((item) => item.key !== set.key))}
            style={({ pressed }) => [
              styles.setRemove,
              { opacity: sets.length === 1 ? 0.25 : pressed ? 0.6 : 1 },
            ]}>
            <X size={16} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
        </View>
      ))}
      <View style={styles.addRow}>
        <Button
          label="세트 추가"
          variant="secondary"
          size="small"
          disabled={sets.length >= MAX_SETS}
          icon={(color) => <Plus size={14} color={color} strokeWidth={2.2} />}
          onPress={add}
        />
      </View>
    </View>
  );
}

function SetInput({
  label,
  value,
  placeholder,
  decimal = false,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  decimal?: boolean;
  onChange: (text: string) => void;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glass = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.textSecondary}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      maxLength={6}
      style={[
        styles.setCell,
        styles.setInput,
        glass,
        {
          color: theme.text,
          backgroundColor: glass?.backgroundColor ?? theme.backgroundElement,
          borderColor: glass?.borderColor ?? theme.border,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  pair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  pairItem: {
    flex: 1,
    minWidth: 0,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  setNumber: {
    width: 28,
    textAlign: 'center',
  },
  setCell: {
    flex: 1,
    minWidth: 0,
  },
  setInput: {
    height: 40,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    fontSize: 16,
  },
  setRemove: {
    width: 24,
    alignItems: 'center',
  },
  addRow: {
    flexDirection: 'row',
  },
});
