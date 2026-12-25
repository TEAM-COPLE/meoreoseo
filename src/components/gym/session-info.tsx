import { Flame } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextField } from '@/components/ui/text-field';
import { openTimePicker } from '@/components/ui/time-picker-modal';
import { Spacing } from '@/constants/theme';
import { formatMinutes, INTENSITY_OPTIONS, type WorkoutIntensity } from '@/lib/workouts';

import { Chip, ChipRow, Stepper } from './common';

/** 운동 한 번의 제목·시간·강도·메모를 적는 칸들. 끝내기 창과 지난 운동 적기가 함께 쓴다. */

export type SessionInfo = {
  title: string;
  /** 운동한 시간(분). 적지 않았으면 null */
  minutes: number | null;
  intensity: WorkoutIntensity;
  /** 워치로 잰 칼로리처럼 직접 적은 값. 비워 두면 앱이 계산한다 */
  calories: string;
  memo: string;
};

const MAX_MINUTES = 1440;
/** 시간을 적지 않은 상태에서 고르기 시작할 값 */
const START_MINUTES = 60;

export function SessionInfoFields({
  info,
  titleHint,
  kcal,
  knowsWeight,
  onChange,
}: {
  info: SessionInfo;
  /** 제목을 비워 두었을 때 쓸 이름 */
  titleHint: string;
  /** 앱이 계산한 칼로리. 몸무게나 시간을 몰라 계산할 수 없으면 null */
  kcal: number | null;
  /** 계산에 쓸 몸무게를 아는지 */
  knowsWeight: boolean;
  onChange: (patch: Partial<SessionInfo>) => void;
}) {
  const minutes = info.minutes ?? 0;

  async function pickMinutes() {
    const initial = info.minutes ?? START_MINUTES;
    const result = await openTimePicker({
      title: '운동 시간',
      mode: 'duration',
      initialHour: Math.min(23, Math.floor(initial / 60)),
      initialMinute: initial % 60,
      allowClear: info.minutes !== null,
      clearLabel: '비우기',
    });
    if (result.kind === 'select') {
      onChange({ minutes: result.hour * 60 + result.minute || null });
    } else if (result.kind === 'clear') {
      onChange({ minutes: null });
    }
  }

  return (
    <>
      <TextField
        label="제목"
        value={info.title}
        onChangeText={(title) => onChange({ title })}
        placeholder={titleHint}
        maxLength={60}
      />
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.rowLabel}>
          운동 시간
        </ThemedText>
        <Stepper
          label="운동 시간"
          text={info.minutes === null ? '적지 않음' : formatMinutes(info.minutes)}
          onPressText={() => void pickMinutes()}
          minusDisabled={minutes <= 1}
          plusDisabled={minutes >= MAX_MINUTES}
          onMinus={() => onChange({ minutes: Math.max(1, minutes - 5) })}
          onPlus={() =>
            onChange({
              minutes:
                info.minutes === null ? START_MINUTES : Math.min(MAX_MINUTES, minutes + 5),
            })
          }
        />
      </View>
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.rowLabel}>
          운동 강도
        </ThemedText>
        <ChipRow>
          {INTENSITY_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={info.intensity === option.value}
              onPress={() => onChange({ intensity: option.value })}
            />
          ))}
        </ChipRow>
      </View>
      <TextField
        label="소모 칼로리 (선택, kcal)"
        value={info.calories}
        onChangeText={(text) => onChange({ calories: text.replace(/\D/g, '').slice(0, 5) })}
        inputMode="numeric"
        leftIcon={<Flame size={15} color="#F97316" strokeWidth={2} />}
        placeholder={
          kcal !== null
            ? `비워 두면 약 ${kcal} kcal`
            : knowsWeight
              ? '운동 시간을 적으면 저절로 계산돼요'
              : '몸무게를 적어 두면 저절로 계산돼요'
        }
      />
      <TextField
        label="메모 (선택)"
        value={info.memo}
        onChangeText={(memo) => onChange({ memo })}
        placeholder="예: 컨디션이 좋았다. 어깨가 조금 뻐근했다."
        maxLength={500}
        multiline
        minHeight={64}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  rowLabel: {
    flexShrink: 0,
  },
});
