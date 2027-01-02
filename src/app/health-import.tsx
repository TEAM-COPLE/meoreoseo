import { router } from 'expo-router';
import { HeartPulse } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { CardTitle } from '@/components/gym/common';
import { leaveToWorkouts } from '@/components/gym/use-leave-guard';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SkeletonList } from '@/components/ui/loading-animation';
import { Card, Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useBodyWeight } from '@/hooks/use-gym';
import { useTodayISO } from '@/hooks/use-today';
import { useWorkouts } from '@/hooks/use-workouts';
import { useAuth } from '@/lib/auth';
import { formatMonthDayClock } from '@/lib/clock-format';
import { addDays, toISODate } from '@/lib/dates';
import { errorMessage } from '@/lib/format';
import { saveToOutbox } from '@/lib/gym-store';
import { healthSupported, openHealthSettings, readHealthSessions } from '@/lib/health-connect';
import {
  importId,
  importState,
  importValues,
  sourceLabel,
  type HealthSession,
} from '@/lib/health-import';
import { formatKm } from '@/lib/running';
import { formatKcal, formatMinutes } from '@/lib/workouts';

/** 헬스 커넥트는 권한을 준 날의 30일 전까지만 보여 준다. 경계에서 빠지지 않게 조금 짧게 잡는다. */
const DAYS = 28;

type Load =
  | { status: 'idle' | 'loading' | 'missing' | 'denied' }
  | { status: 'error'; message: string }
  | { status: 'ok'; sessions: HealthSession[] };

/** 삼성 헬스에 있는 운동 가운데 고른 것만 멀어서로 가져오는 화면 (Android 앱에서만 쓴다) */
export default function HealthImportScreen() {
  const { userId } = useAuth();
  const { format } = useClockFormat();
  const weight = useBodyWeight();
  const today = useTodayISO();
  // 자정 무렵의 운동까지 견줄 수 있게 하루 더 읽는다.
  const existing = useWorkouts(addDays(today, -DAYS - 1), today);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  /** 처음 고른 상태에서 사용자가 바꾼 것들 */
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);

  async function read() {
    setLoad({ status: 'loading' });
    setNotice(null);
    setChanged(new Set());
    try {
      setLoad(await readHealthSessions(DAYS));
    } catch (error) {
      setLoad({ status: 'error', message: errorMessage(error) });
    }
  }

  const sessions = load.status === 'ok' ? load.sessions : null;
  const rows = existing.data;
  const items = useMemo(() => {
    if (!sessions || !rows || !userId) return null;
    return sessions.map((session) => {
      const id = importId(userId, session.id);
      const values = importValues(session, toISODate(new Date(session.startedAt)), weight);
      return { id, session, values, state: importState(id, values, rows) };
    });
  }, [sessions, rows, userId, weight]);
  // 새 운동은 처음부터 골라 두고, 비슷한 기록이 있는 것은 빼 둔다.
  const isPicked = (item: { id: string; state: string }) =>
    item.state !== 'saved' && (item.state === 'new') !== changed.has(item.id);
  const picked = items?.filter(isPicked) ?? [];

  function toggle(id: string) {
    setChanged((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setNotice(null);
    try {
      await saveToOutbox(picked.map(({ id, values }) => ({ kind: 'workout', id, values })));
      setChanged(new Set());
      setNotice({ text: `운동 ${picked.length}개를 가져왔어요.` });
    } catch (error) {
      setNotice({ text: errorMessage(error), bad: true });
    } finally {
      setSaving(false);
    }
  }

  const loading = load.status === 'loading' || (sessions !== null && existing.isPending);
  return (
    <Screen title="삼성 헬스에서 가져오기" onBack={leaveToWorkouts} hideSettings>
      {!healthSupported ? (
        <ThemedText type="small" themeColor="textSecondary">
          Android 휴대폰의 멀어서 앱에서만 쓸 수 있어요.
        </ThemedText>
      ) : load.status === 'idle' ? (
        <Card>
          <CardTitle title="먼저 삼성 헬스에서 한 번만 켜 주세요" />
          <ThemedText type="small" themeColor="textSecondary">
            1. 삼성 헬스를 열고 설정 → 헬스 커넥트로 들어가요.{'\n'}
            2. 운동, 거리, 심박수, 칼로리 쓰기를 허용해요.{'\n'}
            3. 여기로 돌아와 아래 버튼을 누르고, 멀어서가 읽는 것도 허용해요.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            멀어서는 읽기만 하고, 아래에서 고른 운동만 저장해요. 삼성 헬스의 기록은 바뀌지 않아요.
          </ThemedText>
          <Button
            label={`최근 ${DAYS / 7}주 운동 불러오기`}
            icon={(color) => <HeartPulse size={16} color={color} strokeWidth={2.2} />}
            onPress={() => void read()}
          />
          <Button
            label="개인정보처리방침 보기"
            variant="secondary"
            size="small"
            onPress={() => router.push('/privacy')}
          />
        </Card>
      ) : null}

      {load.status === 'missing' ? (
        <Problem
          text="헬스 커넥트가 없거나 오래된 버전이에요. Play 스토어에서 '헬스 커넥트'를 설치하거나 업데이트해 주세요."
          action="Play 스토어 열기"
          onAction={() =>
            void Linking.openURL('market://details?id=com.google.android.apps.healthdata').catch(
              () => {},
            )
          }
          onRetry={() => void read()}
        />
      ) : null}
      {load.status === 'denied' ? (
        <Problem
          text="운동을 읽을 권한이 없어요. 헬스 커넥트의 앱 권한에서 멀어서의 '운동'을 허용해 주세요."
          action="헬스 커넥트 열기"
          onAction={openHealthSettings}
          onRetry={() => void read()}
        />
      ) : null}
      {load.status === 'error' ? <Problem text={load.message} onRetry={() => void read()} /> : null}
      {existing.error && sessions ? (
        <Problem
          text="멀어서에 이미 있는 기록을 확인하지 못했어요. 같은 운동이 두 번 저장되지 않도록 확인한 다음 가져올 수 있어요."
          onRetry={() => void existing.refetch()}
        />
      ) : null}
      {loading ? <SkeletonList /> : null}

      {notice ? (
        <ThemedText
          type="small"
          themeColor={notice.bad ? 'danger' : 'textSecondary'}
          accessibilityLiveRegion="polite">
          {notice.text}
        </ThemedText>
      ) : null}

      {items && !loading ? (
        items.length === 0 ? (
          <Problem
            text={`최근 ${DAYS / 7}주 동안의 운동이 없어요. 삼성 헬스에서 헬스 커넥트를 방금 켰다면 조금 뒤에 다시 불러와 주세요.`}
            onRetry={() => void read()}
          />
        ) : (
          <>
            {items.map((item) => (
              <Card
                key={item.id}
                accessibilityLabel={`${item.values.title} ${isPicked(item) ? '고름' : '고르지 않음'}`}
                onPress={item.state === 'saved' ? undefined : () => toggle(item.id)}>
                <View style={styles.row}>
                  <Checkbox
                    label={item.values.title}
                    checked={item.state === 'saved' || isPicked(item)}
                    disabled={item.state === 'saved'}
                    onPress={() => toggle(item.id)}
                  />
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{item.values.title}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatMonthDayClock(new Date(item.session.startedAt).toISOString(), format)} ·{' '}
                      {sourceLabel(item.session.source)}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {[
                        formatMinutes(item.values.duration_minutes ?? 0),
                        item.values.distance_km ? formatKm(item.values.distance_km) : null,
                        item.values.calories ? formatKcal(item.values.calories) : null,
                        item.session.avgHr ? `평균 ${Math.round(item.session.avgHr)}bpm` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </ThemedText>
                    {item.state !== 'new' ? (
                      <ThemedText type="smallBold" themeColor="textSecondary">
                        {item.state === 'saved' ? '이미 가져왔어요' : '비슷한 기록이 이미 있어요'}
                      </ThemedText>
                    ) : null}
                  </View>
                </View>
              </Card>
            ))}
            <Button
              label={picked.length > 0 ? `운동 ${picked.length}개 가져오기` : '가져올 운동을 고르세요'}
              disabled={picked.length === 0}
              loading={saving}
              onPress={() => void save()}
            />
          </>
        )
      ) : null}
    </Screen>
  );
}

function Problem({
  text,
  action,
  onAction,
  onRetry,
}: {
  text: string;
  action?: string;
  onAction?: () => void;
  onRetry: () => void;
}) {
  return (
    <Card>
      <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
        {text}
      </ThemedText>
      <View style={styles.row}>
        {action && onAction ? (
          <Button label={action} size="small" onPress={onAction} style={styles.flex} />
        ) : null}
        <Button
          label="다시 불러오기"
          size="small"
          variant="secondary"
          onPress={onRetry}
          style={styles.flex}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
});
