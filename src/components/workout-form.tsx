import {
  Activity,
  Clock,
  Dumbbell,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Trophy,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type ColorValue } from 'react-native';

import { GymHint } from '@/components/gym/gym-hint';
import { RunFields } from '@/components/running/run-fields';
import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { FormModal } from '@/components/ui/form-modal';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { openTimePicker } from '@/components/ui/time-picker-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { useDeleteWorkout, useSaveWorkout, type WorkoutValues } from '@/hooks/use-workouts';
import { todayISO } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { formatClock, parseClock } from '@/lib/gym';
import { readRunDraft, runDraftOf, RUNNING, runOf, wholeMinutes, type RunDraft } from '@/lib/running';
import {
  activitiesOf,
  activityOf,
  CATEGORY_OPTIONS,
  CUSTOM_ACTIVITY,
  effectiveMinutes,
  formatKcal,
  formatMinutes,
  INTENSITY_OPTIONS,
  parseNumber,
  totalVolume,
  workoutCalories,
  type Workout,
  type WorkoutCategory,
  type WorkoutIntensity,
  type WorkoutSet,
} from '@/lib/workouts';

const MAX_SETS = 30;
const DURATION_PRESETS = [15, 30, 45, 60] as const;

const CATEGORY_ICONS: Record<WorkoutCategory, LucideIcon> = {
  strength: Dumbbell,
  cardio: Activity,
  sports: Trophy,
  other: Sparkles,
};

const INTENSITY_LEVEL: Record<WorkoutIntensity, 1 | 2 | 3> = {
  light: 1,
  moderate: 2,
  vigorous: 3,
};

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
  /** 새로 적을 때 처음에 골라 둘 운동. 예: 'running' */
  startWith?: string;
  onClose: () => void;
  /** 지운 뒤에 할 일. 넘기지 않으면 양식만 닫는다 */
  onDeleted?: () => void;
};

/** 운동 기록 추가·수정 양식 */
export function WorkoutForm({
  workout,
  date,
  bodyWeight,
  startWith = 'gym',
  onClose,
  onDeleted = onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassInput = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;
  const sectionBg = isGlass
    ? (glassInput?.backgroundColor ?? theme.backgroundSelected)
    : theme.backgroundSelected;
  const sectionBorder = glassInput?.borderColor ?? theme.border;
  const inputBg = glassInput?.backgroundColor ?? theme.backgroundElement;

  const save = useSaveWorkout();
  const remove = useDeleteWorkout();
  const [day, setDay] = useState(workout?.workout_date ?? date);
  const [category, setCategory] = useState<WorkoutCategory>(
    workout?.category ?? activityOf(startWith)?.category ?? 'strength',
  );
  const [activity, setActivity] = useState(workout?.activity ?? startWith);
  const [customTitle, setCustomTitle] = useState(
    workout && !activityOf(workout.activity) ? workout.title : '',
  );
  const [sets, setSets] = useState<SetDraft[]>(() => draftsOf(workout));
  const [minutes, setMinutes] = useState(textOf(workout?.duration_minutes));
  const [distance, setDistance] = useState(textOf(workout?.distance_km));
  const [run, setRun] = useState<RunDraft>(() => runDraftOf(workout ? runOf(workout) : null));
  const [intensity, setIntensity] = useState<WorkoutIntensity>(workout?.intensity ?? 'moderate');
  const [calories, setCalories] = useState(textOf(workout?.calories));
  const [customKcalOpen, setCustomKcalOpen] = useState(workout?.calories != null);
  const [memo, setMemo] = useState(workout?.memo ?? '');
  const [error, setError] = useState<string | null>(null);

  const isStrength = category === 'strength';
  const isRun = activity === RUNNING;
  const isCustom = !activityOf(activity);
  const categoryOptionsWithIcons = CATEGORY_OPTIONS.map((opt) => ({
    ...opt,
    icon: CATEGORY_ICONS[opt.value],
  }));
  const activityList = activitiesOf(category);

  /** 운동을 바꾼다. 러닝은 시간을 초까지 적으므로, 적어 둔 시간을 서로 옮겨 준다. */
  function changeActivity(next: string) {
    if (next === activity) return;
    if (next === RUNNING && parsedDuration !== null) {
      setRun({ ...run, clock: formatClock(parsedDuration * 60) });
    } else if (isRun) {
      const seconds = parseClock(run.clock);
      setMinutes(seconds ? String(wholeMinutes(seconds)) : '');
    }
    setActivity(next);
    setError(null);
  }

  function changeCategory(next: WorkoutCategory) {
    if (next === category) return;
    setCategory(next);
    changeActivity(activitiesOf(next)[0]?.key ?? CUSTOM_ACTIVITY);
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

    const running = isRun ? readRunDraft(run) : null;
    if (running && 'problem' in running) return running;

    const duration = running
      ? wholeMinutes(running.run.seconds)
      : parseNumber(minutes, 1, 1440);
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
        run: running?.run ?? null,
      },
    };
  }

  // 적는 동안 예상 칼로리를 바로 보여 준다. 아직 덜 적었으면 보여 주지 않는다.
  const current = readValues();
  const values = 'values' in current ? current.values : null;
  const estimate = values ? workoutCalories({ ...values, calories: null }, bodyWeight) : null;
  const manualKcal = parseNumber(calories, 0, 20000);
  const displayKcal =
    manualKcal !== undefined && manualKcal !== null ? Math.round(manualKcal) : estimate;
  const guessedMinutes =
    values && values.duration_minutes === null ? effectiveMinutes(values) : null;

  const durationValue = parseNumber(minutes, 1, 1440);
  const parsedDuration =
    durationValue !== undefined && durationValue !== null && Number.isInteger(durationValue)
      ? durationValue
      : null;

  async function pickDuration() {
    const initialTotal = parsedDuration ?? 30;
    const res = await openTimePicker({
      title: '운동 시간',
      mode: 'duration',
      initialHour: Math.min(23, Math.floor(initialTotal / 60)),
      initialMinute: initialTotal % 60,
      allowClear: parsedDuration !== null,
      clearLabel: '비우기',
    });
    if (res.kind === 'select') {
      const total = res.hour * 60 + res.minute;
      setMinutes(total > 0 ? String(total) : '');
      setError(null);
    } else if (res.kind === 'clear') {
      setMinutes('');
      setError(null);
    }
  }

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
      onDeleted();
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
      {!workout && category === 'strength' ? <GymHint date={day} onLeave={onClose} /> : null}

      {/* 1. 종목 선택 카드 */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: sectionBg, borderColor: sectionBorder },
        ]}>
        <Segmented
          options={categoryOptionsWithIcons}
          value={category}
          onChange={changeCategory}
          singleLine
        />

        <View style={styles.chipGrid} accessibilityRole="radiogroup">
          {activityList.map((item) => {
            const selected = !isCustom && activity === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => changeActivity(item.key)}
                style={({ pressed }) => [
                  styles.activityChip,
                  {
                    backgroundColor: selected ? theme.tint : inputBg,
                    borderColor: selected ? theme.tint : sectionBorder,
                    opacity: pressed ? 0.76 : 1,
                  },
                ]}>
                <ThemedText
                  type={selected ? 'smallBold' : 'small'}
                  style={{
                    fontSize: 12,
                    color: selected ? theme.onTint : theme.text,
                  }}>
                  {item.label}
                </ThemedText>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: isCustom }}
            onPress={() => changeActivity(CUSTOM_ACTIVITY)}
            style={({ pressed }) => [
              styles.activityChip,
              {
                backgroundColor: isCustom ? theme.tint : inputBg,
                borderColor: isCustom ? theme.tint : sectionBorder,
                borderStyle: isCustom ? 'solid' : 'dashed',
                opacity: pressed ? 0.76 : 1,
              },
            ]}>
            <Pencil
              size={11}
              color={isCustom ? theme.onTint : theme.textSecondary}
              strokeWidth={2}
            />
            <ThemedText
              type={isCustom ? 'smallBold' : 'small'}
              style={{
                fontSize: 12,
                color: isCustom ? theme.onTint : theme.textSecondary,
              }}>
              직접 쓰기
            </ThemedText>
          </Pressable>
        </View>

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
      </View>

      {/* 2. 근력 세트 기록 카드 */}
      {isStrength ? (
        <SetEditor
          sets={sets}
          sectionBg={sectionBg}
          sectionBorder={sectionBorder}
          inputBg={inputBg}
          onChange={(next) => {
            setSets(next);
            setError(null);
          }}
        />
      ) : null}

      {/* 3. 시간 · 거리 · 운동 강도 카드 */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: sectionBg, borderColor: sectionBorder },
        ]}>
        {isRun ? (
          <RunFields
            draft={run}
            distance={distance}
            colors={{ background: inputBg, border: sectionBorder }}
            onChange={(patch) => {
              setRun({ ...run, ...patch });
              setError(null);
            }}
            onChangeDistance={(text) => {
              setDistance(text);
              setError(null);
            }}
          />
        ) : (
          <>
            <View style={styles.pair}>
              <View style={styles.pairItem}>
                <View style={styles.durationField}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.fieldLabel}>
                    {isStrength ? '운동 시간 (선택)' : '운동 시간'}
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="운동 시간 선택"
                    onPress={() => {
                      void pickDuration();
                    }}
                    style={({ pressed }) => [
                      styles.durationBtn,
                      {
                        backgroundColor: inputBg,
                        borderColor: parsedDuration !== null ? theme.tint : sectionBorder,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}>
                    <Clock
                      size={15}
                      color={parsedDuration !== null ? theme.tint : theme.textSecondary}
                      strokeWidth={2}
                    />
                    <ThemedText
                      type={parsedDuration !== null ? 'smallBold' : 'default'}
                      numberOfLines={1}
                      style={[
                        styles.durationBtnText,
                        { color: parsedDuration !== null ? theme.text : theme.textSecondary },
                      ]}>
                      {parsedDuration !== null ? formatMinutes(parsedDuration) : '다이얼로 선택'}
                    </ThemedText>
                    {parsedDuration !== null ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="운동 시간 비우기"
                        hitSlop={8}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setMinutes('');
                          setError(null);
                        }}
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                        <X size={15} color={theme.textSecondary} strokeWidth={2} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                </View>
              </View>

              {category === 'cardio' ? (
                <View style={styles.pairItem}>
                  <View style={styles.durationField}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.fieldLabel}>
                      거리 (선택)
                    </ThemedText>
                    <View
                      style={[
                        styles.unitInputBox,
                        { backgroundColor: inputBg, borderColor: sectionBorder },
                      ]}>
                      <TextInput
                        accessibilityLabel="거리"
                        value={distance}
                        onChangeText={(text) => {
                          setDistance(text);
                          setError(null);
                        }}
                        placeholder="5"
                        placeholderTextColor={theme.textSecondary}
                        keyboardType="decimal-pad"
                        maxLength={7}
                        style={[styles.unitInput, { color: theme.text }]}
                      />
                      <ThemedText type="small" themeColor="textSecondary">
                        km
                      </ThemedText>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>

            {/* 빠른 시간 선택 칩 */}
            <View style={styles.presetRow}>
              {DURATION_PRESETS.map((preset) => {
                const active = parsedDuration === preset;
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    onPress={() => {
                      setMinutes(String(preset));
                      setError(null);
                    }}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: active ? theme.tintSoft : inputBg,
                        borderColor: active ? theme.tint : sectionBorder,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 11,
                        color: active ? theme.tint : theme.textSecondary,
                      }}>
                      {formatMinutes(preset)}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        <View style={[styles.divider, { backgroundColor: sectionBorder }]} />

        {/* 운동 강도 카드형 선택 */}
        <View style={styles.durationField}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.fieldLabel}>
            운동 강도
          </ThemedText>
          <View style={styles.intensityRow} accessibilityRole="radiogroup">
            {INTENSITY_OPTIONS.map((opt) => {
              const selected = intensity === opt.value;
              const bars = INTENSITY_LEVEL[opt.value];
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setIntensity(opt.value)}
                  style={({ pressed }) => [
                    styles.intensityBtn,
                    {
                      backgroundColor: selected ? theme.tint : inputBg,
                      borderColor: selected ? theme.tint : sectionBorder,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  <View style={styles.intensityBars}>
                    {[1, 2, 3].map((lvl) => (
                      <View
                        key={lvl}
                        style={[
                          styles.intensityBar,
                          {
                            height: 4 + lvl * 3,
                            backgroundColor:
                              lvl <= bars
                                ? selected
                                  ? theme.onTint
                                  : theme.tint
                                : selected
                                  ? 'rgba(255,255,255,0.25)'
                                  : theme.border,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <ThemedText
                    type={selected ? 'smallBold' : 'small'}
                    style={{
                      fontSize: 12,
                      color: selected ? theme.onTint : theme.text,
                    }}>
                    {opt.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* 4. 칼로리 요약 & 직접 입력 카드 */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: sectionBg, borderColor: sectionBorder },
        ]}>
        <View style={styles.kcalHeader}>
          <View style={styles.kcalLeft}>
            <View style={[styles.kcalIconWrap, { backgroundColor: theme.tintSoft }]}>
              <Flame size={15} color={theme.tint} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <ThemedText type="smallBold" style={{ fontSize: 13 }}>
                {manualKcal !== undefined && manualKcal !== null
                  ? '직접 입력 칼로리'
                  : '예상 소모 칼로리'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                {displayKcal !== null
                  ? guessedMinutes
                    ? `세트당 3분(약 ${guessedMinutes}분) 기준 계산`
                    : '운동 강도와 시간 기준 자동 계산'
                  : bodyWeight === null && !workout?.weight_kg
                    ? '몸무게를 적으면 자동 계산돼요'
                    : '운동 내용을 입력하면 자동 계산돼요'}
              </ThemedText>
            </View>
          </View>

          <View style={styles.kcalRight}>
            {displayKcal !== null ? (
              <ThemedText type="smallBold" themeColor="tint" style={styles.kcalValue}>
                {formatKcal(displayKcal)}
              </ThemedText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setCustomKcalOpen((prev) => !prev)}
              style={({ pressed }) => [
                styles.kcalToggleChip,
                {
                  backgroundColor: customKcalOpen ? theme.tintSoft : inputBg,
                  borderColor: customKcalOpen ? theme.tint : sectionBorder,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}>
              <ThemedText
                type="smallBold"
                style={{
                  fontSize: 11,
                  color: customKcalOpen ? theme.tint : theme.textSecondary,
                }}>
                {customKcalOpen ? '접기' : '직접 입력'}
              </ThemedText>
            </Pressable>
          </View>
        </View>

        {customKcalOpen ? (
          <View
            style={[
              styles.unitInputBox,
              { backgroundColor: inputBg, borderColor: sectionBorder },
            ]}>
            <TextInput
              accessibilityLabel="칼로리 직접 입력"
              value={calories}
              onChangeText={(text) => {
                setCalories(text);
                setError(null);
              }}
              placeholder={estimate !== null ? `비워 두면 약 ${estimate}` : '워치 측정값 입력'}
              placeholderTextColor={theme.textSecondary}
              keyboardType="number-pad"
              maxLength={5}
              style={[styles.unitInput, { color: theme.text }]}
            />
            <ThemedText type="small" themeColor="textSecondary">
              kcal
            </ThemedText>
            {calories.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="칼로리 입력 비우기"
                hitSlop={8}
                onPress={() => {
                  setCalories('');
                  setError(null);
                }}>
                <X size={14} color={theme.textSecondary} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* 5. 날짜 & 메모 */}
      <DateField
        label="날짜"
        value={day}
        onChange={(next) => {
          if (next) setDay(next);
          setError(null);
        }}
      />

      <TextField
        label="메모 (선택)"
        value={memo}
        onChangeText={setMemo}
        placeholder="예: 컨디션 좋았음, 다음엔 5kg 증량"
        maxLength={500}
        multiline
        minHeight={60}
      />
    </FormModal>
  );
}

/** 세트마다 무게와 횟수를 적는 구조화된 카드 */
function SetEditor({
  sets,
  sectionBg,
  sectionBorder,
  inputBg,
  onChange,
}: {
  sets: SetDraft[];
  sectionBg: ColorValue;
  sectionBorder: ColorValue;
  inputBg: ColorValue;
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

  const validSets: WorkoutSet[] = [];
  for (const draft of sets) {
    const w = parseNumber(draft.weight, 0, 1000);
    const r = parseNumber(draft.reps, 1, 1000);
    if (w !== undefined && r && Number.isInteger(r)) {
      validSets.push({ weight: w || null, reps: r });
    }
  }
  const volume = totalVolume(validSets);

  return (
    <View
      style={[
        styles.sectionCard,
        { backgroundColor: sectionBg, borderColor: sectionBorder },
      ]}>
      <View style={styles.setCardHeader}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.fieldLabel}>
          세트 기록
        </ThemedText>
        {validSets.length > 0 ? (
          <View style={[styles.setSummaryBadge, { backgroundColor: theme.tintSoft }]}>
            <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.tint }}>
              {validSets.length}세트
              {volume > 0 ? ` · 총 ${Math.round(volume).toLocaleString('ko-KR')}kg` : ''}
            </ThemedText>
          </View>
        ) : null}
      </View>

      <View style={styles.setList}>
        {sets.map((set, index) => (
          <View key={set.key} style={styles.setRow}>
            <View style={[styles.setIndexBadge, { backgroundColor: theme.tintSoft }]}>
              <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.tint }}>
                {index + 1}
              </ThemedText>
            </View>

            <View
              style={[
                styles.setInputWrap,
                { backgroundColor: inputBg, borderColor: sectionBorder },
              ]}>
              <TextInput
                accessibilityLabel={`${index + 1}세트 무게`}
                value={set.weight}
                onChangeText={(weight) => edit(set.key, { weight })}
                placeholder="맨몸"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                maxLength={6}
                style={[styles.setInputText, { color: theme.text }]}
              />
              <ThemedText type="small" themeColor="textSecondary" style={styles.setUnit}>
                kg
              </ThemedText>
            </View>

            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.setTimes}>
              ×
            </ThemedText>

            <View
              style={[
                styles.setInputWrap,
                { backgroundColor: inputBg, borderColor: sectionBorder },
              ]}>
              <TextInput
                accessibilityLabel={`${index + 1}세트 횟수`}
                value={set.reps}
                onChangeText={(reps) => edit(set.key, { reps })}
                placeholder="10"
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                maxLength={4}
                style={[styles.setInputText, { color: theme.text }]}
              />
              <ThemedText type="small" themeColor="textSecondary" style={styles.setUnit}>
                회
              </ThemedText>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}세트 지우기`}
              hitSlop={8}
              disabled={sets.length === 1}
              onPress={() => onChange(sets.filter((item) => item.key !== set.key))}
              style={({ pressed }) => [
                styles.setRemoveBtn,
                { opacity: sets.length === 1 ? 0.22 : pressed ? 0.6 : 1 },
              ]}>
              <X size={15} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="세트 추가"
        disabled={sets.length >= MAX_SETS}
        onPress={add}
        style={({ pressed }) => [
          styles.addSetBtn,
          {
            backgroundColor: inputBg,
            borderColor: sectionBorder,
            opacity: sets.length >= MAX_SETS ? 0.4 : pressed ? 0.72 : 1,
          },
        ]}>
        <Plus size={14} color={theme.tint} strokeWidth={2.3} />
        <ThemedText type="smallBold" style={{ fontSize: 12, color: theme.tint }}>
          세트 추가
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  fieldLabel: {
    fontSize: 12,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  activityChip: {
    minHeight: 32,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  pairItem: {
    flex: 1,
    minWidth: 0,
  },
  durationField: {
    gap: 6,
  },
  durationBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  durationBtnText: {
    flex: 1,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  unitInputBox: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unitInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    paddingVertical: 6,
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    flex: 1,
    minHeight: 30,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  intensityBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  intensityBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  intensityBar: {
    width: 3,
    borderRadius: 2,
  },
  kcalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  kcalLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kcalIconWrap: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  kcalRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  kcalValue: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  kcalToggleChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  setCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  setSummaryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  setList: {
    gap: 8,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  setIndexBadge: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setInputWrap: {
    flex: 1,
    minWidth: 0,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  setInputText: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
  setUnit: {
    fontSize: 11,
  },
  setTimes: {
    fontSize: 13,
  },
  setRemoveBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetBtn: {
    height: 36,
    borderRadius: Radius.medium,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
});
