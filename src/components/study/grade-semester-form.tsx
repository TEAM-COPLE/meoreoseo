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

/** 대학교 학기 추가 양식. '2026년 2학기' 같은 이름을 만들어 돌려준다. */
export function GradeSemesterForm({
  onAdd,
  onClose,
}: {
  onAdd: (semester: string) => void;
  onClose: () => void;
}) {
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [term, setTerm] = useState<(typeof TERMS)[number]['value']>('1학기');
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!/^(19|20)\d{2}$/.test(year.trim())) {
      setError('연도를 네 자리 숫자로 입력해 주세요. (예: 2026)');
      return;
    }
    onAdd(`${year.trim()}년 ${term}`);
  }

  return (
    <FormModal
      title="학기 추가"
      submitLabel="추가"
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
      <Segmented label="학기" options={TERMS} value={term} onChange={setTerm} />
    </FormModal>
  );
}
