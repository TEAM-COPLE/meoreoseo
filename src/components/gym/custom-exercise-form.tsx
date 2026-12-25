import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormModal } from '@/components/ui/form-modal';
import { TextField } from '@/components/ui/text-field';
import { useGymCatalog } from '@/hooks/use-gym';
import { confirm, errorMessage } from '@/lib/format';
import { TRACKING_OPTIONS, type Tracking } from '@/lib/gym';
import {
  customKey,
  EQUIPMENT_OPTIONS,
  MUSCLE_GROUPS,
  MUSCLE_LABELS,
  type Equipment,
  type ExerciseInfo,
  type Muscle,
} from '@/lib/gym-exercises';
import { saveToOutbox } from '@/lib/gym-store';
import { generateId } from '@/lib/local-db';

import { Chip, ChipRow } from './common';

const MUSCLES = MUSCLE_GROUPS.flatMap((group) => group.muscles);

/** 사전에 없는 종목을 직접 만들거나 고치는 양식 */
export function CustomExerciseForm({
  editing = null,
  initialName = '',
  used = false,
  onClose,
  onSaved,
  onDelete,
}: {
  /** 고칠 종목. 새로 만들 때는 null */
  editing?: ExerciseInfo | null;
  initialName?: string;
  /** 이미 이 종목으로 적은 기록이 있는지. 있으면 적는 방식을 바꾸지 못한다 */
  used?: boolean;
  onClose: () => void;
  onSaved?: (info: ExerciseInfo) => void;
  /** 종목을 지우고 화면을 떠나는 일. 고칠 때만 넘긴다 */
  onDelete?: (id: string) => Promise<void>;
}) {
  const catalog = useGymCatalog();
  const [name, setName] = useState(editing?.name ?? initialName);
  const [muscle, setMuscle] = useState<Muscle>(editing?.muscle ?? 'chest');
  const [secondary, setSecondary] = useState<readonly Muscle[]>(editing?.secondary ?? []);
  const [equipment, setEquipment] = useState<Equipment>(editing?.equipment ?? 'machine');
  const [tracking, setTracking] = useState<Tracking>(editing?.tracking ?? 'weight');
  const [memo, setMemo] = useState(editing?.tip ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('종목 이름을 적어 주세요.');
      return;
    }
    if (catalog.list.some((info) => info.name === trimmed && info.key !== editing?.key)) {
      setError('같은 이름의 종목이 이미 있어요. 다른 이름을 적어 주세요.');
      return;
    }
    const id = editing?.customId ?? generateId();
    const others = secondary.filter((item) => item !== muscle);
    setBusy(true);
    try {
      await saveToOutbox([
        {
          kind: 'exercise',
          id,
          values: {
            name: trimmed,
            muscle,
            secondary: [...others],
            equipment,
            tracking,
            memo: memo.trim() || null,
          },
        },
      ]);
      onSaved?.({
        key: customKey(id),
        name: trimmed,
        aliases: '',
        muscle,
        secondary: others,
        equipment,
        tracking,
        tip: memo.trim(),
        customId: id,
      });
      onClose();
    } catch (e) {
      setBusy(false);
      setError(errorMessage(e));
    }
  }

  async function deleteExercise() {
    if (
      !editing?.customId ||
      !onDelete ||
      !(await confirm({
        title: `'${editing.name}' 종목을 지울까요?`,
        message: '종목 목록에서 사라져요. 이미 적은 운동 기록은 그대로 남아요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      await onDelete(editing.customId);
    } catch (e) {
      setBusy(false);
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={editing ? '종목 고치기' : '종목 만들기'}
      onClose={onClose}
      onSubmit={submit}
      submitting={busy}
      onDelete={onDelete ? deleteExercise : undefined}
      error={error}>
      <TextField
        label="종목 이름"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder="예: 랜드마인 프레스"
        maxLength={60}
      />
      <Field label="주로 쓰는 근육">
        <ChipRow>
          {MUSCLES.map((value) => (
            <Chip
              key={value}
              label={MUSCLE_LABELS[value]}
              selected={muscle === value}
              onPress={() => setMuscle(value)}
            />
          ))}
        </ChipRow>
      </Field>
      <Field label="함께 쓰는 근육 (선택, 여러 개)">
        <ChipRow>
          {MUSCLES.filter((value) => value !== muscle && value !== 'cardio' && value !== 'full').map(
            (value) => (
              <Chip
                key={value}
                label={MUSCLE_LABELS[value]}
                selected={secondary.includes(value)}
                onPress={() =>
                  setSecondary((list) =>
                    list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
                  )
                }
              />
            ),
          )}
        </ChipRow>
      </Field>
      <Field label="기구">
        <ChipRow>
          {EQUIPMENT_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={equipment === option.value}
              onPress={() => setEquipment(option.value)}
            />
          ))}
        </ChipRow>
      </Field>
      <Field label="세트마다 적는 것">
        <ChipRow>
          {TRACKING_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={tracking === option.value}
              disabled={used && tracking !== option.value}
              onPress={() => setTracking(option.value)}
            />
          ))}
        </ChipRow>
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {used
            ? '이미 이 종목으로 적은 기록이 있어서 바꿀 수 없어요.'
            : `예: ${TRACKING_OPTIONS.find((option) => option.value === tracking)?.example}`}
        </ThemedText>
      </Field>
      <TextField
        label="하는 방법이나 메모 (선택)"
        value={memo}
        onChangeText={setMemo}
        placeholder="예: 발을 어깨너비로 벌리고 팔꿈치는 몸에 붙이기"
        maxLength={500}
        multiline
        minHeight={64}
      />
    </FormModal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
