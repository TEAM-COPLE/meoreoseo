import { useState } from 'react';

import { FormModal } from '@/components/ui/form-modal';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';

const TERMS = [
  { value: '1학기', label: '1학기' },
  { value: '여름학기', label: '여름' },
  { value: '2학기', label: '2학기' },
  { value: '겨울학기', label: '겨울' },
] as const;

type TermValue = (typeof TERMS)[number]['value'];

function defaultTerm(): TermValue {
  return new Date().getMonth() + 1 <= 7 ? '1학기' : '2학기';
}

/**
 * 시간표와 성적이 함께 쓰는 통합 대학교 학기 추가 양식.
 * 연도와 학기를 골라 '2026년 1학기' 형식으로 만든다.
 */
export function GradeSemesterForm({
  existingSemesters,
  submitting = false,
  onAdd,
  onClose,
}: {
  /** 이미 등록된 학기 목록(중복 안내용) */
  existingSemesters?: readonly string[];
  submitting?: boolean;
  onAdd: (semester: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [term, setTerm] = useState<TermValue>(defaultTerm);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmedYear = year.trim();
    if (!/^(19|20)\d{2}$/.test(trimmedYear)) {
      setError('연도를 네 자리 숫자로 입력해 주세요. (예: 2026)');
      return;
    }
    const semesterName = `${trimmedYear}년 ${term}`;
    if (existingSemesters?.some((s) => s.trim() === semesterName)) {
      setError(`'${semesterName}'는 이미 추가되어 있어요.`);
      return;
    }
    try {
      await onAdd(semesterName);
    } catch (e) {
      setError(e instanceof Error ? e.message : '학기를 추가하지 못했어요.');
    }
  }

  return (
    <FormModal
      title="학기 추가"
      submitLabel="추가"
      submitting={submitting}
      onClose={onClose}
      onSubmit={submit}
      error={error}>
      <TextField
        label="연도"
        value={year}
        onChangeText={(text) => {
          setYear(text);
          setError(null);
        }}
        keyboardType="number-pad"
        maxLength={4}
      />
      <Segmented
        label="학기"
        options={TERMS}
        value={term}
        onChange={(next) => {
          setTerm(next);
          setError(null);
        }}
      />
    </FormModal>
  );
}
