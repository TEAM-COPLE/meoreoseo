import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormModal } from '@/components/ui/form-modal';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useDeleteBodyProfile, useSaveBodyProfile } from '@/hooks/use-workouts';
import { confirm, errorMessage } from '@/lib/format';
import {
  ACTIVITY_LEVELS,
  parseNumber,
  type ActivityLevel,
  type BodyProfile,
} from '@/lib/workouts';

type Sex = 'male' | 'female' | 'none';

const SEX_OPTIONS = [
  { value: 'male', label: '남성' },
  { value: 'female', label: '여성' },
  { value: 'none', label: '선택 안 함' },
] as const;

/** 기초대사량 계산에 쓰는 신체 정보 양식 */
export function BodyProfileForm({
  profile,
  onClose,
}: {
  profile: BodyProfile | null;
  onClose: () => void;
}) {
  const save = useSaveBodyProfile();
  const remove = useDeleteBodyProfile();
  const [height, setHeight] = useState(profile ? String(profile.height_cm) : '');
  const [weight, setWeight] = useState(profile ? String(profile.weight_kg) : '');
  const [birthYear, setBirthYear] = useState(profile ? String(profile.birth_year) : '');
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'none');
  const [level, setLevel] = useState<ActivityLevel>(profile?.activity_level ?? 'low');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const cm = parseNumber(height, 80, 250);
    const kg = parseNumber(weight, 20, 400);
    const thisYear = new Date().getFullYear();
    const year = parseNumber(birthYear, thisYear - 110, thisYear - 5);
    if (!cm) return setError('키를 80~250cm 사이 숫자로 적어 주세요.');
    if (!kg) return setError('몸무게를 20~400kg 사이 숫자로 적어 주세요.');
    if (!year || !Number.isInteger(year)) {
      return setError('태어난 해를 네 자리 숫자로 적어 주세요. 예: 2005');
    }
    try {
      await save.mutateAsync({
        height_cm: Math.round(cm * 10) / 10,
        weight_kg: Math.round(kg * 10) / 10,
        birth_year: year,
        sex: sex === 'none' ? null : sex,
        activity_level: level,
      });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteProfile() {
    if (
      !(await confirm({
        title: '신체 정보를 삭제할까요?',
        message:
          '키, 몸무게, 태어난 해, 성별이 삭제됩니다. 운동 기록과, 기록마다 함께 적힌 몸무게는 그대로 남아요.',
        confirmLabel: '삭제',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title="신체 정보"
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || remove.isPending}
      onDelete={profile ? deleteProfile : undefined}
      error={error}>
      <ThemedText type="small" themeColor="textSecondary">
        기초대사량과 운동 칼로리를 계산하는 데에만 쓰고, 나만 볼 수 있어요.
      </ThemedText>
      <View style={styles.pair}>
        <View style={styles.pairItem}>
          <TextField
            label="키(cm)"
            value={height}
            onChangeText={(text) => {
              setHeight(text);
              setError(null);
            }}
            placeholder="예: 170"
            keyboardType="decimal-pad"
            maxLength={5}
          />
        </View>
        <View style={styles.pairItem}>
          <TextField
            label="몸무게(kg)"
            value={weight}
            onChangeText={(text) => {
              setWeight(text);
              setError(null);
            }}
            placeholder="예: 65"
            keyboardType="decimal-pad"
            maxLength={5}
          />
        </View>
      </View>
      <TextField
        label="태어난 해"
        value={birthYear}
        onChangeText={(text) => {
          setBirthYear(text);
          setError(null);
        }}
        placeholder="예: 2005"
        keyboardType="number-pad"
        maxLength={4}
      />
      <Segmented label="성별(계산식이 달라요)" options={SEX_OPTIONS} value={sex} onChange={setSex} />
      <Segmented
        label="운동을 뺀 평소 활동"
        options={ACTIVITY_LEVELS}
        value={level}
        onChange={setLevel}
      />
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
});
