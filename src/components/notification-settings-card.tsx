import { router } from 'expo-router';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckSquare,
  ChevronRight,
  Clock,
  Flame,
  GraduationCap,
  Newspaper,
  Repeat,
  Sun,
  Target,
} from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Card } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { TimeDialPicker } from '@/components/ui/time-dial-picker';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import {
  useNotificationSettings,
  useSaveNotificationSettings,
} from '@/hooks/use-notification-settings';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { formatClockTime } from '@/lib/clock-format';
import { notificationsSupported, requestNotificationPermission } from '@/lib/notifications';
import { type NotificationSettings } from '@/lib/reminders';

type EditingTarget =
  | 'briefing'
  | 'news'
  | 'todos'
  | 'events'
  | 'habits'
  | 'timetableDaily'
  | 'timetableBefore'
  | 'exams'
  | null;

const LEAD_OPTIONS = [
  { value: 0, label: '정각' },
  { value: 5, label: '5분 전' },
  { value: 10, label: '10분 전' },
  { value: 15, label: '15분 전' },
  { value: 30, label: '30분 전' },
  { value: 60, label: '1시간 전' },
] as const;

const LECTURE_LEAD_OPTIONS = [
  { value: 10, label: '10분 전' },
  { value: 30, label: '30분 전' },
  { value: 60, label: '1시간 전' },
  { value: 120, label: '2시간 전' },
  { value: 180, label: '3시간 전' },
] as const;

function lectureLeadLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) return `강의 ${minutes / 60}시간 전`;
  return `강의 ${minutes}분 전`;
}

/** 설정 화면에 놓이는 알림 설정 상자. 실제 예약은 notification-sync.tsx 가 한다. */
export function NotificationSettingsCard() {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { format: clockFormat } = useClockFormat();
  const formatTimeLabel = (hour: number, minute: number) =>
    formatClockTime(hour, minute, clockFormat);
  const insetSurface = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, 'input')
    : { backgroundColor: theme.backgroundSelected, borderColor: theme.border };
  const settings = useNotificationSettings().data;
  const save = useSaveNotificationSettings();
  const [denied, setDenied] = useState(false);
  const [editing, setEditing] = useState<EditingTarget>(null);

  if (!notificationsSupported) {
    return (
      <Card>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <Bell size={16} color={theme.tint} />
            <ThemedText type="default" style={styles.title}>
              알림
            </ThemedText>
          </View>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          알림은 휴대폰 앱에서만 받을 수 있습니다.
        </ThemedText>
      </Card>
    );
  }

  if (!settings) return null;

  const activeCount = [
    settings.briefing,
    settings.news,
    settings.routines,
    settings.todos,
    settings.events,
    settings.habits,
    settings.timetableDaily,
    settings.timetableBefore,
    settings.exams,
  ].filter(Boolean).length;

  function update(changes: Partial<NotificationSettings>) {
    if (settings) save.mutate({ ...settings, ...changes });
  }

  async function setEnabled(enabled: boolean) {
    if (!enabled) {
      setDenied(false);
      update({ enabled: false });
      return;
    }
    const allowed = await requestNotificationPermission().catch(() => false);
    setDenied(!allowed);
    if (allowed) update({ enabled: true });
  }

  return (
    <Card>
      {/* 상단 헤더 */}
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <Bell size={17} color={theme.tint} />
          <ThemedText type="default" style={styles.title}>
            알림
          </ThemedText>
        </View>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor: settings.enabled ? theme.tintSoft : theme.backgroundSelected,
              borderColor: settings.enabled ? theme.tint : theme.border,
            },
          ]}>
          <ThemedText
            type="smallBold"
            style={{
              fontSize: 11,
              color: settings.enabled ? theme.tint : theme.textSecondary,
            }}>
            {settings.enabled ? `${activeCount}개 켜짐` : '꺼짐'}
          </ThemedText>
        </View>
      </View>

      {/* 전체 알림 마스터 스위치 */}
      <View style={[styles.masterBox, insetSurface]}>
        <Row
          icon={
            settings.enabled ? (
              <Bell size={16} color={theme.tint} />
            ) : (
              <BellOff size={16} color={theme.textSecondary} />
            )
          }
          label="알림 받기"
          description="일상 스케줄과 대학교 시간표 알림을 켜거나 끕니다."
          value={settings.enabled}
          onChange={setEnabled}
          isFirst
          isLast
        />
      </View>

      {denied ? (
        <View
          style={[
            styles.denied,
            insetSurface,
            { borderColor: theme.danger },
          ]}>
          <ThemedText type="small" themeColor="danger">
            휴대폰에서 알림이 꺼져 있습니다. 설정에서 알림을 허용한 뒤 다시 켜 주세요.
          </ThemedText>
          <Button
            label="휴대폰 설정 열기"
            variant="secondary"
            size="small"
            onPress={() => Linking.openSettings()}
          />
        </View>
      ) : null}

      {settings.enabled ? (
        <>
          {/* 그룹 1: 일상 · 스케줄 */}
          <SectionGroup title="일상 · 스케줄">
            <Row
              icon={<Sun size={15} color={settings.briefing ? theme.tint : theme.textSecondary} />}
              label="아침 브리핑"
              description="날씨·할 일·일정을 매일 한 번에 요약"
              value={settings.briefing}
              onChange={(briefing) => update({ briefing })}
              timeText={`매일 ${formatTimeLabel(settings.briefingHour, settings.briefingMinute)}`}
              onEditTime={() => setEditing('briefing')}
              isFirst
            />
            <Row
              icon={<Newspaper size={15} color={settings.news ? theme.tint : theme.textSecondary} />}
              label="아침 뉴스"
              description="오늘의 이슈 뉴스 알림, 누르면 최신 뉴스 보기"
              value={settings.news}
              onChange={(news) => update({ news })}
              timeText={`매일 ${formatTimeLabel(settings.newsHour, settings.newsMinute)}`}
              onEditTime={() => setEditing('news')}
            />
            <Row
              icon={<Repeat size={15} color={settings.routines ? theme.tint : theme.textSecondary} />}
              label="하루 루틴"
              description="루틴마다 지정한 요일·시각에 알림"
              value={settings.routines}
              onChange={(routines) => update({ routines })}
              timeText="루틴별 설정"
              actionLabel="루틴 관리"
              onEditTime={() => router.push('/routines')}
            />
            <Row
              icon={<CheckSquare size={15} color={settings.todos ? theme.tint : theme.textSecondary} />}
              label="할 일"
              description="마감일 당일 지정 시각에 알림"
              value={settings.todos}
              onChange={(todos) => update({ todos })}
              timeText={`마감일 ${formatTimeLabel(settings.todoHour, settings.todoMinute)}`}
              onEditTime={() => setEditing('todos')}
            />
            <Row
              icon={<Calendar size={15} color={settings.events ? theme.tint : theme.textSecondary} />}
              label="일정"
              description="시간 지정 일정 및 하루 종일 일정 알림"
              value={settings.events}
              onChange={(events) => update({ events })}
              timeText={`${settings.eventLeadMinutes === 0 ? '정각' : `${settings.eventLeadMinutes}분 전`} · 종일 ${formatTimeLabel(settings.allDayEventHour, settings.allDayEventMinute)}`}
              onEditTime={() => setEditing('events')}
            />
            <Row
              icon={<Flame size={15} color={settings.habits ? theme.tint : theme.textSecondary} />}
              label="습관"
              description="그날 아직 체크하지 않은 습관 리마인드"
              value={settings.habits}
              onChange={(habits) => update({ habits })}
              timeText={`매일 ${formatTimeLabel(settings.habitHour, settings.habitMinute)}`}
              onEditTime={() => setEditing('habits')}
              isLast
            />
          </SectionGroup>

          {/* 그룹 2: 공부 · 시간표 */}
          <SectionGroup title="공부 · 시간표">
            <Row
              icon={<Target size={15} color={settings.exams ? theme.tint : theme.textSecondary} />}
              label="시험·과제 D-day"
              description="7일 전, 3일 전, 하루 전에 알림"
              value={settings.exams}
              onChange={(exams) => update({ exams })}
              timeText={`그날 ${formatTimeLabel(settings.examHour, settings.examMinute)}`}
              onEditTime={() => setEditing('exams')}
              isFirst
            />
            <Row
              icon={
                <GraduationCap
                  size={15}
                  color={settings.timetableDaily ? theme.tint : theme.textSecondary}
                />
              }
              label="오늘의 강의 요약"
              description="오늘 있는 강의를 매일 한 번에 알림"
              value={settings.timetableDaily}
              onChange={(timetableDaily) => update({ timetableDaily })}
              timeText={`매일 ${formatTimeLabel(settings.timetableDailyHour, settings.timetableDailyMinute)}`}
              onEditTime={() => setEditing('timetableDaily')}
            />
            <Row
              icon={
                <Clock
                  size={15}
                  color={settings.timetableBefore ? theme.tint : theme.textSecondary}
                />
              }
              label="다음 강의 시작 전"
              description="수업 시작 전 과목명과 강의실 알림"
              value={settings.timetableBefore}
              onChange={(timetableBefore) => update({ timetableBefore })}
              timeText={lectureLeadLabel(settings.timetableBeforeMinutes)}
              onEditTime={() => setEditing('timetableBefore')}
              isLast
            />
          </SectionGroup>
        </>
      ) : null}

      {/* 그룹 3: 시스템 (전체 알림과 별도 동작) */}
      <SectionGroup title="시스템">
        <Row
          icon={
            <AlertTriangle
              size={15}
              color={settings.errors ? theme.danger : theme.textSecondary}
            />
          }
          label="오류 알림"
          description="앱 오류 발생 시 즉시 알림 (같은 오류 5분 쿨다운)"
          value={settings.errors}
          onChange={(errors) => update({ errors })}
          isFirst
          isLast
        />
      </SectionGroup>

      {settings.enabled ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
          * 휴대폰 절전 모드에서는 알림이 몇 분 늦게 도착할 수 있습니다.
        </ThemedText>
      ) : null}

      {editing ? (
        <NotificationTimeModal
          target={editing}
          settings={settings}
          onSave={(changes) => {
            update(changes);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Card>
  );
}

function SectionGroup({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const groupSurface = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, 'input')
    : { backgroundColor: theme.backgroundSelected, borderColor: theme.border };
  return (
    <View style={styles.groupWrap}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupLabel}>
        {title}
      </ThemedText>
      <View style={[styles.groupBox, groupSurface]}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  description,
  value,
  onChange,
  timeText,
  onEditTime,
  actionLabel = '변경',
  isFirst = false,
  isLast = false,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  timeText?: string;
  onEditTime?: () => void;
  actionLabel?: string;
  isFirst?: boolean;
  isLast?: boolean;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const isDark = useColorScheme() === 'dark';
  const chipBg = isGlass
    ? resolvedScheme === 'dark'
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(15, 23, 42, 0.05)'
    : theme.backgroundElement;
  const badgeBg = isGlass
    ? value
      ? resolvedScheme === 'dark'
        ? 'rgba(255, 255, 255, 0.14)'
        : 'rgba(15, 23, 42, 0.09)'
      : resolvedScheme === 'dark'
        ? 'rgba(255, 255, 255, 0.07)'
        : 'rgba(15, 23, 42, 0.04)'
    : value
      ? theme.tintSoft
      : theme.backgroundElement;
  const onThumbColor = isDark ? '#FFFFFF' : '#111114';
  const offThumbColor = isDark ? '#A1A1AA' : '#FFFFFF';
  const onTrackColor = isDark ? '#52525B' : '#C8C8D2';
  const webSwitchProps =
    Platform.OS === 'web'
      ? ({ activeThumbColor: onThumbColor } as Record<string, string>)
      : {};

  return (
    <View
      style={[
        styles.rowWrap,
        !isFirst && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        isFirst && styles.rowFirst,
        isLast && styles.rowLast,
      ]}>
      <View style={styles.row}>
        <View style={[styles.iconBadge, { backgroundColor: badgeBg }]}>{icon}</View>
        <View style={styles.rowText}>
          <ThemedText type="smallBold" style={styles.rowTitle}>
            {label}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.rowDesc}>
            {description}
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{ true: onTrackColor, false: theme.border }}
          thumbColor={value ? onThumbColor : offThumbColor}
          ios_backgroundColor={theme.border}
          {...webSwitchProps}
        />
      </View>

      {value && timeText && onEditTime ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} ${actionLabel}`}
          onPress={onEditTime}
          style={({ pressed }) => [
            styles.timeChip,
            {
              backgroundColor: chipBg,
              borderColor: theme.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}>
          <ThemedText
            type="smallBold"
            themeColor="tint"
            numberOfLines={1}
            style={{ fontSize: 12, flexShrink: 1 }}>
            {timeText}
          </ThemedText>
          <View style={styles.timeChipAction}>
            <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
              {actionLabel}
            </ThemedText>
            <ChevronRight size={13} color={theme.textSecondary} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const TARGET_TITLES: Record<Exclude<EditingTarget, null>, string> = {
  briefing: '아침 브리핑 알림 시각',
  news: '아침 뉴스 알림 시각',
  todos: '할 일 알림 시각',
  events: '일정 알림 설정',
  habits: '습관 알림 시각',
  timetableDaily: '오늘의 강의 요약 시각',
  timetableBefore: '다음 강의 시작 전 알림',
  exams: '시험·과제 알림 시각',
};

function NotificationTimeModal({
  target,
  settings,
  onSave,
  onClose,
}: {
  target: Exclude<EditingTarget, null>;
  settings: NotificationSettings;
  onSave: (changes: Partial<NotificationSettings>) => void;
  onClose: () => void;
}) {
  const initialHour =
    target === 'briefing'
      ? settings.briefingHour
      : target === 'news'
        ? settings.newsHour
        : target === 'todos'
        ? settings.todoHour
        : target === 'habits'
          ? settings.habitHour
          : target === 'timetableDaily'
            ? settings.timetableDailyHour
            : target === 'exams'
              ? settings.examHour
              : settings.allDayEventHour;
  const initialMinute =
    target === 'briefing'
      ? settings.briefingMinute
      : target === 'news'
        ? settings.newsMinute
        : target === 'todos'
        ? settings.todoMinute
        : target === 'habits'
          ? settings.habitMinute
          : target === 'timetableDaily'
            ? settings.timetableDailyMinute
            : target === 'exams'
              ? settings.examMinute
              : settings.allDayEventMinute;

  const [hour, setHour] = useState(initialHour);
  const [minute, setMinute] = useState(initialMinute);
  const { format: clockFormat } = useClockFormat();
  const [leadMinutes, setLeadMinutes] = useState(settings.eventLeadMinutes);
  const [lectureLeadMinutes, setLectureLeadMinutes] = useState(settings.timetableBeforeMinutes);

  function handleSave() {
    if (target === 'briefing') {
      onSave({ briefingHour: hour, briefingMinute: minute });
    } else if (target === 'news') {
      onSave({ newsHour: hour, newsMinute: minute });
    } else if (target === 'todos') {
      onSave({ todoHour: hour, todoMinute: minute });
    } else if (target === 'habits') {
      onSave({ habitHour: hour, habitMinute: minute });
    } else if (target === 'timetableDaily') {
      onSave({ timetableDailyHour: hour, timetableDailyMinute: minute });
    } else if (target === 'exams') {
      onSave({ examHour: hour, examMinute: minute });
    } else if (target === 'timetableBefore') {
      onSave({ timetableBeforeMinutes: lectureLeadMinutes });
    } else {
      onSave({
        eventLeadMinutes: leadMinutes,
        allDayEventHour: hour,
        allDayEventMinute: minute,
      });
    }
  }

  return (
    <ThemedModal visible onClose={onClose} maxWidth={380} dismissOnBackdrop>
      <ModalHeader title={TARGET_TITLES[target]} onClose={onClose} />

      {target === 'events' ? (
        <Segmented
          label="시간 지정 일정 알림"
          options={LEAD_OPTIONS}
          value={leadMinutes}
          onChange={setLeadMinutes}
        />
      ) : null}

      {target === 'timetableBefore' ? (
        <Segmented
          label="강의 시작 전 알림 시점"
          options={LECTURE_LEAD_OPTIONS}
          value={lectureLeadMinutes}
          onChange={setLectureLeadMinutes}
        />
      ) : (
        <View style={styles.pickerSection}>
          <View style={styles.pickerHeader}>
            <ThemedText type="small" themeColor="textSecondary">
              {target === 'events' ? '하루 종일 일정 알림 시각' : '알림 시각'}
            </ThemedText>
            <ThemedText type="smallBold" themeColor="tint">
              {formatClockTime(hour, minute, clockFormat)}
            </ThemedText>
          </View>
          <TimeDialPicker
            hour={hour}
            minute={minute}
            onChange={(nextHour, nextMinute) => {
              setHour(nextHour);
              setMinute(nextMinute);
            }}
          />
        </View>
      )}

      <View style={styles.modalActions}>
        <Button label="취소" variant="secondary" size="small" onPress={onClose} />
        <Button label="저장" size="small" onPress={handleSave} />
      </View>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontWeight: '700',
    fontSize: 16,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  masterBox: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupWrap: {
    gap: 6,
    marginTop: 2,
  },
  groupLabel: {
    fontSize: 11,
    paddingHorizontal: 4,
    letterSpacing: 0.2,
  },
  groupBox: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rowWrap: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    gap: 8,
  },
  rowFirst: {
    paddingTop: 12,
  },
  rowLast: {
    paddingBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
  },
  rowDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  timeChip: {
    marginLeft: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.small,
    borderWidth: 1,
  },
  timeChipAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  denied: {
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 2,
  },
  modalTitle: {
    fontWeight: '700',
    fontSize: 17,
  },
  pickerSection: {
    gap: Spacing.two,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
});
