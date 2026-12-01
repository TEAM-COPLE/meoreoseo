import { Platform, Share } from 'react-native';

import { isDevMode, requireUserId } from '@/lib/auth';
import {
  localListHabits,
  localListNotes,
  localListRoutines,
  localListStudySessions,
  localListTodos,
  localListTransactions,
} from '@/lib/local-db';
import { supabase } from '@/lib/supabase';

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

async function deliverFile(filename: string, mimeType: string, content: string) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({
    title: filename,
    message: content,
  });
}

async function fetchAllData() {
  const uid = requireUserId();
  if (isDevMode()) {
    const [todos, notes, habits, routines, transactions, studySessions] = await Promise.all([
      localListTodos(),
      localListNotes(),
      localListHabits(),
      localListRoutines(),
      localListTransactions('1970-01-01', '2999-12-31'),
      localListStudySessions('1970-01-01', '2999-12-31'),
    ]);
    return { todos, notes, habits, routines, transactions, studySessions };
  }

  const [todosRes, notesRes, habitsRes, routinesRes, txRes, studyRes] = await Promise.all([
    supabase.from('todos').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
    supabase.from('notes').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
    supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    supabase.from('routines').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select('*')
      .eq('user_id', uid)
      .order('occurred_on', { ascending: false }),
    supabase
      .from('study_sessions')
      .select('*')
      .eq('user_id', uid)
      .order('started_at', { ascending: false }),
  ]);

  return {
    todos: todosRes.data ?? [],
    notes: notesRes.data ?? [],
    habits: habitsRes.data ?? [],
    routines: routinesRes.data ?? [],
    transactions: txRes.data ?? [],
    studySessions: studyRes.data ?? [],
  };
}

/** 전체 데이터를 JSON 백업 파일로 내보낸다. */
export async function exportAllDataAsJson() {
  const data = await fetchAllData();
  const stamp = new Date().toISOString().slice(0, 10);
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'meoreoseo',
      ...data,
    },
    null,
    2,
  );
  await deliverFile(`meoreoseo-backup-${stamp}.json`, 'application/json;charset=utf-8', payload);
}

/** 가계부 내역을 CSV 파일로 내보낸다. */
export async function exportMoneyAsCsv() {
  const { transactions } = await fetchAllData();
  const stamp = new Date().toISOString().slice(0, 10);
  const csv = toCsv(
    ['날짜', '구분', '분류', '금액', '메모'],
    transactions.map((tx) => [
      tx.occurred_on,
      tx.kind === 'income' ? '수입' : '지출',
      tx.category,
      tx.amount,
      tx.memo ?? '',
    ]),
  );
  await deliverFile(`meoreoseo-money-${stamp}.csv`, 'text/csv;charset=utf-8', csv);
}
