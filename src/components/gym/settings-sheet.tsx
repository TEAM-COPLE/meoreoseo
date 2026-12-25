import { Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Segmented } from '@/components/ui/segmented';
import { Spacing } from '@/constants/theme';
import { useGymPrefs } from '@/hooks/use-gym';
import { formatRest, type WeightUnit } from '@/lib/gym';
import { MAX_REST_SECONDS } from '@/lib/gym-prefs';
import { changePrefs } from '@/lib/gym-store';

import { Sheet, Stepper, SwitchRow } from './common';

const UNITS: readonly { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'kg (킬로그램)' },
  { value: 'lb', label: 'lb (파운드)' },
];

/** 헬스 기록 설정. 바꾸는 즉시 저장된다. */
export function GymSettingsSheet({ onClose }: { onClose: () => void }) {
  const prefs = useGymPrefs();
  return (
    <Sheet title="헬스 설정" onClose={onClose}>
      <View style={styles.group}>
        <Segmented
          label="무게 단위"
          options={UNITS}
          value={prefs.unit}
          onChange={(unit) => changePrefs({ set: { unit } })}
        />
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          종목마다 다르게 쓰고 싶으면 운동 중에 종목의 ⋯ 메뉴에서 바꿀 수 있어요.
        </ThemedText>
      </View>
      <View style={styles.row}>
        <ThemedText type="small" style={styles.label}>
          기본 쉬는 시간
        </ThemedText>
        <Stepper
          label="기본 쉬는 시간"
          text={formatRest(prefs.rest)}
          minusDisabled={prefs.rest <= 0}
          plusDisabled={prefs.rest >= MAX_REST_SECONDS}
          onMinus={() => changePrefs({ set: { rest: Math.max(0, prefs.rest - 15) } })}
          onPlus={() =>
            changePrefs({ set: { rest: Math.min(MAX_REST_SECONDS, prefs.rest + 15) } })
          }
        />
      </View>
      <View style={styles.row}>
        <ThemedText type="small" style={styles.label}>
          일주일 목표
        </ThemedText>
        <Stepper
          label="일주일 목표 횟수"
          text={`주 ${prefs.weeklyGoal}회`}
          minusDisabled={prefs.weeklyGoal <= 1}
          plusDisabled={prefs.weeklyGoal >= 7}
          onMinus={() => changePrefs({ set: { weeklyGoal: prefs.weeklyGoal - 1 } })}
          onPlus={() => changePrefs({ set: { weeklyGoal: prefs.weeklyGoal + 1 } })}
        />
      </View>
      <SwitchRow
        label="세트를 끝내면 쉬는 시간 재기"
        value={prefs.autoRest}
        onChange={(autoRest) => changePrefs({ set: { autoRest } })}
      />
      <SwitchRow
        label="쉬는 시간이 끝나면 종소리"
        description={`듣고 있던 음악은 멈추지 않아요. 진동은 앱의 타이머 진동 설정을 따라요.${
          Platform.OS === 'android'
            ? ' 다른 앱을 보고 있으면 알림으로 알려 주는데, 휴대폰이 배터리를 아끼느라 늦게 울릴 수 있어요.'
            : ''
        }`}
        value={prefs.sound}
        onChange={(sound) => changePrefs({ set: { sound } })}
      />
      <SwitchRow
        label="힘든 정도(RPE) 칸 보이기"
        description="세트마다 얼마나 힘들었는지 6~10으로 적어요."
        value={prefs.rpe}
        onChange={(rpe) => changePrefs({ set: { rpe } })}
      />
      <SwitchRow
        label="운동하는 동안 화면 켜 두기"
        value={prefs.keepAwake}
        onChange={(keepAwake) => changePrefs({ set: { keepAwake } })}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  label: {
    fontWeight: '600',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
