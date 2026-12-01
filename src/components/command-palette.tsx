import { router } from 'expo-router';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Clock,
  Flame,
  Plus,
  Search,
  Settings,
  StickyNote,
  Sun,
  Timer,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useEvents } from '@/hooks/use-events';
import { useNotes } from '@/hooks/use-notes';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { useSaveTodo, useTodos } from '@/hooks/use-todos';
import { useSaveTransaction, useTransactions } from '@/hooks/use-transactions';
import { formatDate, yearMonthOf } from '@/lib/dates';
import { errorMessage, formatWon } from '@/lib/format';

type PaletteListener = () => void;
const listeners = new Set<PaletteListener>();

/** 어디서나 전역 검색 · 빠른 입력 팔레트를 연다. */
export function openCommandPalette() {
  listeners.forEach((fn) => fn());
}

type NavShortcut = {
  id: string;
  label: string;
  sub: string;
  href:
    | '/'
    | '/todos'
    | '/calendar'
    | '/study'
    | '/notes'
    | '/money'
    | '/report'
    | '/habits'
    | '/routines'
    | '/settings'
    | '/note/new';
  Icon: LucideIcon;
};

const NAV_SHORTCUTS: readonly NavShortcut[] = [
  { id: 'report', label: '주간 · 월간 통합 리포트', sub: '공부·할 일·습관·지출 한눈에 보기', href: '/report', Icon: BarChart3 },
  { id: 'new-note', label: '새 메모 바로 쓰기', sub: '빈 메모장 열기', href: '/note/new', Icon: Plus },
  { id: 'today', label: '오늘', sub: '대시보드 홈', href: '/', Icon: Sun },
  { id: 'todos', label: '할 일', sub: '할 일 목록', href: '/todos', Icon: CheckSquare },
  { id: 'calendar', label: '일정', sub: '달력 · 구글 캘린더', href: '/calendar', Icon: Calendar },
  { id: 'study', label: '공부', sub: '타이머 · 비행기 · 지하철 · 그룹', href: '/study', Icon: Timer },
  { id: 'notes', label: '메모', sub: '메모 목록', href: '/notes', Icon: StickyNote },
  { id: 'money', label: '가계부', sub: '수입 · 지출 · 예산', href: '/money', Icon: Wallet },
  { id: 'habits', label: '습관', sub: '스트릭 · 횟수 관리', href: '/habits', Icon: Flame },
  { id: 'routines', label: '루틴', sub: '하루 시간표 관리', href: '/routines', Icon: Clock },
  { id: 'settings', label: '설정', sub: '테마 · 탭 커스텀 · 백업', href: '/settings', Icon: Settings },
];

type Mode = 'search' | 'quick-todo' | 'quick-expense';

/**
 * 전역 검색 + 화면 바로가기 + 빠른 입력(할 일 · 지출) 커맨드 팔레트.
 * 웹에서는 Cmd/Ctrl + K 로 어디서나 열 수 있다.
 */
export function CommandPaletteHost({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const onOpen = () => setOpen(true);
    listeners.add(onOpen);
    return () => {
      listeners.delete(onOpen);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, open]);

  if (!enabled || !open) return null;
  return <CommandPaletteModal onClose={() => setOpen(false)} />;
}

function CommandPaletteModal({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const today = useTodayISO();
  const month = yearMonthOf(today);

  const todos = useTodos(true);
  const notes = useNotes();
  const events = useEvents(month);
  const transactions = useTransactions(month);
  const saveTodo = useSaveTodo();
  const saveTx = useSaveTransaction();

  const [mode, setMode] = useState<Mode>('search');
  const [query, setQuery] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickMemo, setQuickMemo] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const keyword = query.trim().toLowerCase();

  const matchedNav = useMemo(() => {
    if (!keyword) return NAV_SHORTCUTS.slice(0, 6);
    return NAV_SHORTCUTS.filter(
      (item) =>
        item.label.toLowerCase().includes(keyword) ||
        item.sub.toLowerCase().includes(keyword),
    );
  }, [keyword]);

  const matchedTodos = useMemo(() => {
    if (!keyword) return [];
    return (todos.data ?? [])
      .filter(
        (t) =>
          t.title.toLowerCase().includes(keyword) ||
          (t.notes ?? '').toLowerCase().includes(keyword),
      )
      .slice(0, 5);
  }, [todos.data, keyword]);

  const matchedNotes = useMemo(() => {
    if (!keyword) return [];
    return (notes.data ?? [])
      .filter(
        (n) =>
          n.title.toLowerCase().includes(keyword) ||
          n.body.toLowerCase().includes(keyword),
      )
      .slice(0, 5);
  }, [notes.data, keyword]);

  const matchedEvents = useMemo(() => {
    if (!keyword) return [];
    return (events.data ?? [])
      .filter((e) => e.title.toLowerCase().includes(keyword))
      .slice(0, 4);
  }, [events.data, keyword]);

  const matchedTx = useMemo(() => {
    if (!keyword) return [];
    return (transactions.data ?? [])
      .filter(
        (tx) =>
          tx.category.toLowerCase().includes(keyword) ||
          (tx.memo ?? '').toLowerCase().includes(keyword),
      )
      .slice(0, 4);
  }, [transactions.data, keyword]);

  function navigate(href: string) {
    onClose();
    router.push(href as never);
  }

  async function submitQuickTodo() {
    const title = quickTitle.trim();
    if (!title || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await saveTodo.mutateAsync({
        title,
        notes: null,
        due_date: today,
        start_date: null,
        priority: 0,
        repeat: null,
        repeat_start: null,
        tag_id: null,
      });
      setQuickTitle('');
      setFeedback('오늘 할 일에 추가했어요.');
    } catch (e) {
      setFeedback(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitQuickExpense() {
    const numeric = Number(quickAmount.replace(/[^\d]/g, ''));
    if (!numeric || numeric <= 0 || busy) {
      setFeedback('금액을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await saveTx.mutateAsync({
        kind: 'expense',
        amount: numeric,
        category: '식비',
        memo: quickMemo.trim() || null,
        occurred_on: today,
      });
      setQuickAmount('');
      setQuickMemo('');
      setFeedback(`${formatWon(numeric)} 지출을 기록했어요.`);
    } catch (e) {
      setFeedback(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.dialog,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          {/* 상단 탭 전환 */}
          <View style={[styles.modeBar, { borderBottomColor: theme.border }]}>
            <View style={styles.modeTabs}>
              {(
                [
                  { id: 'search', label: '통합 검색' },
                  { id: 'quick-todo', label: '+ 빠른 할 일' },
                  { id: 'quick-expense', label: '+ 빠른 지출' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => {
                      setMode(tab.id);
                      setFeedback(null);
                    }}
                    style={[
                      styles.modeChip,
                      {
                        backgroundColor: active ? theme.tintSoft : 'transparent',
                        borderColor: active ? theme.tint : 'transparent',
                      },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{ color: active ? theme.tint : theme.textSecondary }}>
                      {tab.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={10}
              onPress={onClose}
              style={styles.closeBtn}>
              <X size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          {mode === 'search' ? (
            <>
              <View style={[styles.searchRow, { borderBottomColor: theme.border }]}>
                <Search size={16} color={theme.textSecondary} strokeWidth={2} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder="메모, 할 일, 일정, 가계부, 화면 이름 검색…"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.searchInput, { color: theme.text }]}
                  returnKeyType="search"
                />
                {query ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <X size={15} color={theme.textSecondary} strokeWidth={2} />
                  </Pressable>
                ) : null}
              </View>

              <ScrollView
                style={styles.results}
                contentContainerStyle={styles.resultsContent}
                keyboardShouldPersistTaps="handled">
                {matchedNotes.length > 0 ? (
                  <View style={styles.group}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
                      메모
                    </ThemedText>
                    {matchedNotes.map((note) => (
                      <Pressable
                        key={note.id}
                        onPress={() => navigate(`/note/${note.id}`)}
                        style={({ pressed }) => [
                          styles.row,
                          { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
                        ]}>
                        <StickyNote size={15} color={theme.tint} strokeWidth={2} />
                        <View style={styles.rowText}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {note.title || '제목 없는 메모'}
                          </ThemedText>
                          {note.body ? (
                            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                              {note.body}
                            </ThemedText>
                          ) : null}
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {matchedTodos.length > 0 ? (
                  <View style={styles.group}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
                      할 일
                    </ThemedText>
                    {matchedTodos.map((todo) => (
                      <Pressable
                        key={todo.id}
                        onPress={() => navigate('/todos')}
                        style={({ pressed }) => [
                          styles.row,
                          { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
                        ]}>
                        <CheckSquare size={15} color={todo.done ? theme.success : theme.tint} strokeWidth={2} />
                        <View style={styles.rowText}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {todo.title}
                          </ThemedText>
                          {todo.due_date ? (
                            <ThemedText type="small" themeColor="textSecondary">
                              {formatDate(todo.due_date)}
                            </ThemedText>
                          ) : null}
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {matchedEvents.length > 0 ? (
                  <View style={styles.group}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
                      이번 달 일정
                    </ThemedText>
                    {matchedEvents.map((ev) => (
                      <Pressable
                        key={ev.id}
                        onPress={() => navigate('/calendar')}
                        style={({ pressed }) => [
                          styles.row,
                          { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
                        ]}>
                        <Calendar size={15} color={theme.tint} strokeWidth={2} />
                        <View style={styles.rowText}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {ev.title}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {ev.event_date}
                          </ThemedText>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {matchedTx.length > 0 ? (
                  <View style={styles.group}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
                      이번 달 가계부
                    </ThemedText>
                    {matchedTx.map((tx) => (
                      <Pressable
                        key={tx.id}
                        onPress={() => navigate('/money')}
                        style={({ pressed }) => [
                          styles.row,
                          { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
                        ]}>
                        <Wallet size={15} color={tx.kind === 'income' ? theme.success : theme.tint} strokeWidth={2} />
                        <View style={styles.rowText}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {tx.memo || tx.category}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {tx.category} · {tx.occurred_on}
                          </ThemedText>
                        </View>
                        <ThemedText type="smallBold">
                          {tx.kind === 'income' ? '+' : '-'}
                          {formatWon(tx.amount)}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {matchedNav.length > 0 ? (
                  <View style={styles.group}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
                      바로가기
                    </ThemedText>
                    {matchedNav.map((item) => {
                      const Icon = item.Icon;
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => navigate(item.href)}
                          style={({ pressed }) => [
                            styles.row,
                            { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
                          ]}>
                          <Icon size={15} color={theme.textSecondary} strokeWidth={2} />
                          <View style={styles.rowText}>
                            <ThemedText type="smallBold">{item.label}</ThemedText>
                            <ThemedText type="small" themeColor="textSecondary">
                              {item.sub}
                            </ThemedText>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {keyword &&
                matchedNav.length === 0 &&
                matchedNotes.length === 0 &&
                matchedTodos.length === 0 &&
                matchedEvents.length === 0 &&
                matchedTx.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <ThemedText type="small" themeColor="textSecondary">
                      &ldquo;{query}&rdquo;에 맞는 항목이 없어요.
                    </ThemedText>
                  </View>
                ) : null}
              </ScrollView>
            </>
          ) : mode === 'quick-todo' ? (
            <View style={styles.quickForm}>
              <ThemedText type="small" themeColor="textSecondary">
                오늘({today}) 마감으로 바로 추가됩니다.
              </ThemedText>
              <TextInput
                autoFocus
                value={quickTitle}
                onChangeText={setQuickTitle}
                placeholder="할 일 제목을 입력하세요"
                placeholderTextColor={theme.textSecondary}
                onSubmitEditing={submitQuickTodo}
                style={[
                  styles.quickInput,
                  {
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
              <Pressable
                disabled={busy || !quickTitle.trim()}
                onPress={submitQuickTodo}
                style={({ pressed }) => [
                  styles.submitBtn,
                  {
                    backgroundColor: theme.tint,
                    opacity: busy || !quickTitle.trim() ? 0.5 : pressed ? 0.8 : 1,
                  },
                ]}>
                <ThemedText type="smallBold" style={{ color: theme.onTint }}>
                  할 일 추가
                </ThemedText>
              </Pressable>
              {feedback ? (
                <ThemedText type="small" themeColor="tint">
                  {feedback}
                </ThemedText>
              ) : null}
            </View>
          ) : (
            <View style={styles.quickForm}>
              <ThemedText type="small" themeColor="textSecondary">
                오늘({today}) 식비 지출로 빠르게 기록됩니다.
              </ThemedText>
              <TextInput
                autoFocus
                value={quickAmount}
                onChangeText={setQuickAmount}
                placeholder="금액 (예: 9500)"
                placeholderTextColor={theme.textSecondary}
                keyboardType="numeric"
                style={[
                  styles.quickInput,
                  {
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
              <TextInput
                value={quickMemo}
                onChangeText={setQuickMemo}
                placeholder="메모 (예: 점심 국밥)"
                placeholderTextColor={theme.textSecondary}
                onSubmitEditing={submitQuickExpense}
                style={[
                  styles.quickInput,
                  {
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
              <Pressable
                disabled={busy || !quickAmount.trim()}
                onPress={submitQuickExpense}
                style={({ pressed }) => [
                  styles.submitBtn,
                  {
                    backgroundColor: theme.tint,
                    opacity: busy || !quickAmount.trim() ? 0.5 : pressed ? 0.8 : 1,
                  },
                ]}>
                <ThemedText type="smallBold" style={{ color: theme.onTint }}>
                  지출 기록
                </ThemedText>
              </Pressable>
              {feedback ? (
                <ThemedText type="small" themeColor="tint">
                  {feedback}
                </ThemedText>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: Platform.OS === 'web' ? 76 : 64,
    paddingHorizontal: Spacing.three,
  },
  dialog: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '78%',
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modeTabs: {
    flexDirection: 'row',
    gap: 6,
  },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  closeBtn: {
    padding: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 2,
  },
  results: {
    maxHeight: 420,
  },
  resultsContent: {
    padding: Spacing.two,
    gap: Spacing.two,
  },
  group: {
    gap: 2,
  },
  groupLabel: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    fontSize: 11,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 9,
    borderRadius: Radius.medium,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  emptyBox: {
    paddingVertical: Spacing.five,
    alignItems: 'center',
  },
  quickForm: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  quickInput: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  submitBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: Radius.medium,
  },
});
