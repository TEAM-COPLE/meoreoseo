import { useState } from 'react';

import { FormModal } from '@/components/ui/form-modal';
import { TextField } from '@/components/ui/text-field';
import { useDeleteStudySubject, useSaveStudySubject } from '@/hooks/use-study';
import { useColorScheme } from '@/hooks/use-theme';
import { confirm, errorMessage } from '@/lib/format';
import type { StudySubject } from '@/lib/study';
import { isHexColor, TAG_COLOR_KEYS, tagColorValue } from '@/lib/tags';

import { RgbColorWheel } from './rgb-color-wheel';

/** 과목 추가·수정 양식 (컬러 휠 + 그라데이션 슬라이더 + HEX/RGB 선택) */
export function StudySubjectForm({
  subject,
  usedColors,
  onClose,
}: {
  subject: StudySubject | null;
  /** 이미 다른 과목이 쓰는 색 (새 과목은 안 쓴 색부터 골라 준다) */
  usedColors: readonly string[];
  onClose: () => void;
}) {
  const scheme = useColorScheme();
  const save = useSaveStudySubject();
  const remove = useDeleteStudySubject();
  const [name, setName] = useState(subject?.name ?? '');
  const [color, setColor] = useState<string>(() => {
    if (subject) {
      if (isHexColor(subject.color)) return subject.color.toUpperCase();
      if ((TAG_COLOR_KEYS as string[]).includes(subject.color)) {
        return tagColorValue(subject.color, scheme);
      }
    }
    const fallbackKey = TAG_COLOR_KEYS.find((key) => !usedColors.includes(key)) ?? 'blue';
    return tagColorValue(fallbackKey, scheme);
  });
  const [draggingColor, setDraggingColor] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) {
      setError('과목 이름을 입력해 주세요.');
      return;
    }
    try {
      await save.mutateAsync({ id: subject?.id, values: { name: name.trim(), color } });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteSubject() {
    if (
      !subject ||
      !(await confirm({
        title: '과목을 삭제할까요?',
        message: `'${subject.name}' 과목을 지워도 공부한 시간 기록은 남아요. (과목 없음으로 바뀌어요)`,
        confirmLabel: '삭제',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync(subject.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={subject ? '과목 수정' : '새 과목'}
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || remove.isPending}
      onDelete={subject ? deleteSubject : undefined}
      scrollEnabled={!draggingColor}
      error={error}>
      <TextField
        label="과목 이름"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder="예: 수학, 토익, 코딩"
        maxLength={20}
        autoFocus={!subject}
      />

      <RgbColorWheel
        value={color}
        onDragChange={setDraggingColor}
        onChange={(nextHex) => {
          setColor(nextHex);
          setError(null);
        }}
      />
    </FormModal>
  );
}
