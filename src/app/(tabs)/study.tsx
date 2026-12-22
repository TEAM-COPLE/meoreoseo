import { router, useLocalSearchParams } from 'expo-router';
import { BarChart3, CalendarDays, Timer, Trophy, User, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { StudyGroupsPanel } from '@/components/study/groups-panel';
import { StudyProfileForm } from '@/components/study/profile-form';
import { StudyRankingPanel } from '@/components/study/ranking-panel';
import { StudyRecordsPanel } from '@/components/study/records-panel';
import {
  openFlightTimerModal,
  openSpaceTimerModal,
} from '@/components/study/study-modal-host';
import { StudyTimerPanel } from '@/components/study/timer-panel';
import { TimetablePanel } from '@/components/study/timetable-panel';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Card, Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Spacing } from '@/constants/theme';
import { useStudyProfile } from '@/hooks/use-study';
import { useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/query';

type Section = 'timer' | 'timetable' | 'records' | 'groups' | 'ranking';

const SECTIONS = [
  { value: 'timer', label: '타이머', icon: Timer },
  { value: 'timetable', label: '시간표', icon: CalendarDays },
  { value: 'records', label: '기록', icon: BarChart3 },
  { value: 'groups', label: '그룹', icon: Users },
  { value: 'ranking', label: '랭킹', icon: Trophy },
] as const;

/**
 * 공부 탭.
 * - 타이머: 과목별로 공부 시간을 잰다
 * - 기록: 연속 공부 일수, 주간 그래프, 월간 달력
 * - 그룹: 친구와 스터디 그룹을 만들어 서로의 공부 시간을 본다
 * - 랭킹: 참여한 모든 사람의 순위
 */
export default function StudyScreen() {
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const isWideWeb = width >= 960;
  const { launch, section: paramSection } = useLocalSearchParams<{
    launch?: string;
    section?: string;
  }>();
  const profile = useStudyProfile();
  const parsedParamSection: Section | null =
    paramSection === 'timer' ||
    paramSection === 'timetable' ||
    paramSection === 'records' ||
    paramSection === 'groups' ||
    paramSection === 'ranking'
      ? paramSection
      : null;
  const [section, setSection] = useState<Section>(parsedParamSection ?? 'timer');
  const [lastParamSection, setLastParamSection] = useState<Section | null>(parsedParamSection);
  if (parsedParamSection && parsedParamSection !== lastParamSection) {
    setLastParamSection(parsedParamSection);
    setSection(parsedParamSection);
  }
  const [initialTimerSubjectId, setInitialTimerSubjectId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);

  useEffect(() => {
    if (parsedParamSection) {
      router.setParams({ section: undefined });
    }
  }, [parsedParamSection]);

  // 위젯 등 외부 딥링크(?launch=flight|space)로 진입 시 해당 테마 타이머 모달을 즉시 연다.
  useEffect(() => {
    if (!launch) return;
    if (launch === 'flight') openFlightTimerModal();
    else if (launch === 'space') openSpaceTimerModal();
    router.setParams({ launch: undefined });
  }, [launch]);

  const isSocialSection = section === 'groups' || section === 'ranking';
  const needsLogin = isSocialSection && !session;
  const needsProfile = !needsLogin && isSocialSection && profile.data === null;

  return (
    <Screen
      title="공부"
      wide={isWideWeb}
      onRefresh={() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ['study-sessions'] }),
          queryClient.invalidateQueries({ queryKey: ['study-subjects'] }),
          ...(session
            ? [
                queryClient.invalidateQueries({ queryKey: ['study-board'] }),
                queryClient.invalidateQueries({ queryKey: ['study-ranking'] }),
                queryClient.invalidateQueries({ queryKey: ['study-groups'] }),
              ]
            : []),
          profile.refetch(),
        ])
      }
      action={
        profile.data ? (
          <Button
            label={profile.data.nickname}
            icon={(color) => <User size={14} color={color} strokeWidth={2} />}
            size="small"
            variant="secondary"
            onPress={() => setEditingProfile(true)}
          />
        ) : undefined
      }>
      <Segmented options={SECTIONS} value={section} onChange={setSection} />

      <PanelTransition
        transitionKey={section}
        orderedKeys={['timer', 'timetable', 'records', 'groups', 'ranking']}
        staggerChildren
        style={styles.sectionPanel}
      >
        {profile.data?.status_message && section === 'timer' ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.motto}>
            “{profile.data.status_message}”
          </ThemedText>
        ) : null}

        {needsLogin ? (
          <Card highlight>
            <ThemedText type="smallBold">그룹과 랭킹은 로그인 후 이용할 수 있어요</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              타이머와 기록은 로그인 없이도 이 기기에 저장되어 바로 쓸 수 있어요. 친구와 함께 공부하려면 설정에서 로그인해 주세요.
            </ThemedText>
          </Card>
        ) : null}

        {needsProfile ? (
          <Card highlight>
            <ThemedText type="smallBold">먼저 공부 프로필을 만들어 주세요</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              그룹과 랭킹에서는 닉네임으로 보여요. 실제 이름이나 이메일은 다른 사람에게 보이지 않아요.
            </ThemedText>
            <View style={styles.row}>
              <Button label="프로필 만들기" size="small" onPress={() => setEditingProfile(true)} />
            </View>
          </Card>
        ) : null}

        {section === 'timer' ? (
          <StudyTimerPanel
            profile={profile.data}
            initialSubjectId={initialTimerSubjectId}
          />
        ) : null}
        {section === 'timetable' ? (
          <TimetablePanel
            onOpenTimer={(subjectId) => {
              if (subjectId) setInitialTimerSubjectId(subjectId);
              setSection('timer');
            }}
          />
        ) : null}
        {section === 'records' ? <StudyRecordsPanel profile={profile.data} /> : null}
        {section === 'groups' && session && profile.data ? <StudyGroupsPanel /> : null}
        {section === 'ranking' && session && profile.data ? <StudyRankingPanel profile={profile.data} /> : null}
      </PanelTransition>

      {editingProfile ? (
        <StudyProfileForm profile={profile.data ?? null} onClose={() => setEditingProfile(false)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionPanel: {
    gap: Spacing.three,
  },
  motto: {
    textAlign: 'center',
    fontStyle: 'italic',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
