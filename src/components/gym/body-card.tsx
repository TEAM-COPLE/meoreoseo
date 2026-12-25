import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { FormModal } from '@/components/ui/form-modal';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useBodyLogs, useDeleteBodyLog, useSaveBodyLog, type BodyLog } from '@/hooks/use-gym';
import { useBodyProfile, useSaveBodyProfile } from '@/hooks/use-workouts';
import { addDays } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { fromKg, toKg, type WeightUnit } from '@/lib/gym';
import { parseNumber } from '@/lib/workouts';

import { ChartCard, LineChart } from './charts';
import { Chip, ChipRow } from './common';
import { datedPoint, DEFAULT_RANGE, RangeChips } from './exercise-charts';

type Kind = 'weight_kg' | 'fat_percent' | 'muscle_kg';

const KINDS: readonly { value: Kind; label: string }[] = [
  { value: 'weight_kg', label: '몸무게' },
  { value: 'fat_percent', label: '체지방률' },
  { value: 'muscle_kg', label: '골격근량' },
];

const tick = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

/** 날짜별 몸무게·체지방률·골격근량 그래프와 적기 */
export function BodyCard({ unit, today }: { unit: WeightUnit; today: string }) {
  const { data: logs = [] } = useBodyLogs();
  const [kind, setKind] = useState<Kind>('weight_kg');
  const [days, setDays] = useState<number>(DEFAULT_RANGE);
  const [writing, setWriting] = useState(false);

  const isPercent = kind === 'fat_percent';
  const format = (value: number) => `${tick(value)}${isPercent ? '%' : unit}`;
  const from = days > 0 ? addDays(today, -days) : '';
  const points = logs.flatMap((log) => {
    const value = log[kind];
    return value === null || log.log_date < from
      ? []
      : [datedPoint(log.log_date, isPercent ? value : fromKg(value, unit), today)];
  });
  const change = points.length > 1 ? points[points.length - 1].value - points[0].value : 0;

  return (
    <>
      <ChartCard
        title="몸 변화"
        points={points}
        format={format}
        emptyText={
          points.length > 0
            ? null
            : logs.length === 0
              ? '몸무게를 적어 두면 운동하면서 어떻게 바뀌는지 그래프로 볼 수 있어요.'
              : '이 기간에는 적은 기록이 없어요.'
        }
        controls={
          logs.length > 0 ? (
            <>
              <ChipRow>
                {KINDS.map((item) => (
                  <Chip
                    key={item.value}
                    label={item.label}
                    selected={item.value === kind}
                    onPress={() => setKind(item.value)}
                  />
                ))}
              </ChipRow>
              <RangeChips days={days} onChange={setDays} />
            </>
          ) : null
        }
        footer={
          <>
            {points.length > 1 ? (
              <ThemedText type="small" themeColor="textSecondary">
                이 기간에 {change === 0 ? '그대로예요.' : `${change > 0 ? '+' : '−'}${format(Math.abs(change))}`}
              </ThemedText>
            ) : null}
            <Button
              label="몸무게 적기"
              variant="secondary"
              icon={(color) => <Plus size={15} color={color} strokeWidth={2.2} />}
              onPress={() => setWriting(true)}
            />
          </>
        }>
        {points.length > 0 ? (
          <LineChart points={points} format={format} formatTick={tick} />
        ) : null}
      </ChartCard>
      {writing ? (
        <BodyLogForm logs={logs} unit={unit} today={today} onClose={() => setWriting(false)} />
      ) : null}
    </>
  );
}

function textsOf(log: BodyLog | undefined, unit: WeightUnit) {
  const kg = (value: number | null | undefined) => (value == null ? '' : tick(fromKg(value, unit)));
  return {
    weight: kg(log?.weight_kg),
    fat: log?.fat_percent == null ? '' : tick(log.fat_percent),
    muscle: kg(log?.muscle_kg),
  };
}

/** 하루의 몸 기록을 적거나 고치는 양식 */
function BodyLogForm({
  logs,
  unit,
  today,
  onClose,
}: {
  logs: readonly BodyLog[];
  unit: WeightUnit;
  today: string;
  onClose: () => void;
}) {
  const save = useSaveBodyLog();
  const remove = useDeleteBodyLog();
  const profile = useBodyProfile().data ?? null;
  const saveProfile = useSaveBodyProfile();
  const logOf = (iso: string) => logs.find((log) => log.log_date === iso);
  const [date, setDate] = useState(today);
  const [texts, setTexts] = useState(() => textsOf(logOf(today), unit));
  const [error, setError] = useState<string | null>(null);
  const existing = logOf(date);
  // 이 날짜 뒤에 잰 몸무게가 없으면 지금 몸무게로 본다.
  const isLatest = !logs.some((log) => log.weight_kg !== null && log.log_date > date);

  function change(patch: Partial<typeof texts>) {
    setTexts((current) => ({ ...current, ...patch }));
    setError(null);
  }

  /** 글자를 숫자로. 비어 있으면 null, 범위를 벗어나면 undefined */
  function read(text: string, min: number, max: number, isWeight: boolean) {
    const value = parseNumber(text, 0, 2000);
    if (value === null || value === undefined) return value;
    const saved = Math.round((isWeight ? toKg(value, unit) : value) * 10) / 10;
    return saved >= min && saved <= max ? saved : undefined;
  }

  async function submit() {
    const weight = read(texts.weight, 20, 400, true);
    const fat = read(texts.fat, 1, 80, false);
    const muscle = read(texts.muscle, 5, 150, true);
    if (weight === undefined) return setError('몸무게를 다시 확인해 주세요.');
    if (fat === undefined) return setError('체지방률을 1~80 사이 숫자로 적어 주세요.');
    if (muscle === undefined) return setError('골격근량을 다시 확인해 주세요.');
    if (weight === null && fat === null && muscle === null) {
      return setError('하나 이상 적어 주세요.');
    }
    try {
      await save.mutateAsync({
        log_date: date,
        weight_kg: weight,
        fat_percent: fat,
        muscle_kg: muscle,
      });
      if (weight !== null && isLatest && profile && profile.weight_kg !== weight) {
        const { height_cm, birth_year, sex, activity_level } = profile;
        await saveProfile.mutateAsync({
          height_cm,
          birth_year,
          sex,
          activity_level,
          weight_kg: weight,
        });
      }
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteLog() {
    if (
      !existing ||
      !(await confirm({
        title: '이날 몸 기록을 지울까요?',
        message: '몸무게, 체지방률, 골격근량이 함께 지워져요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync(existing.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title="몸무게 적기"
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || saveProfile.isPending || remove.isPending}
      onDelete={existing ? deleteLog : undefined}
      error={error}>
      <DateField
        label="잰 날"
        value={date}
        onChange={(iso) => {
          if (!iso) return;
          const next = iso > today ? today : iso;
          setDate(next);
          setTexts(textsOf(logOf(next), unit));
          setError(null);
        }}
      />
      <TextField
        label={`몸무게 (${unit})`}
        value={texts.weight}
        onChangeText={(weight) => change({ weight })}
        inputMode="decimal"
        placeholder={unit === 'kg' ? '예: 65.4' : '예: 144.2'}
        maxLength={6}
      />
      <View style={styles.pair}>
        <View style={styles.pairItem}>
          <TextField
            label="체지방률 (%, 선택)"
            value={texts.fat}
            onChangeText={(fat) => change({ fat })}
            inputMode="decimal"
            placeholder="예: 18.5"
            maxLength={5}
          />
        </View>
        <View style={styles.pairItem}>
          <TextField
            label={`골격근량 (${unit}, 선택)`}
            value={texts.muscle}
            onChangeText={(muscle) => change({ muscle })}
            inputMode="decimal"
            placeholder={unit === 'kg' ? '예: 32.1' : '예: 70.8'}
            maxLength={5}
          />
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        {profile && isLatest
          ? '신체 정보에 적은 몸무게도 함께 바뀌어서, 칼로리를 새 몸무게로 계산해요.'
          : '나만 볼 수 있어요. 아침에 일어나서 재면 가장 고르게 나와요.'}
      </ThemedText>
    </FormModal>
  );
}

const styles = StyleSheet.create({
  pair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  pairItem: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
