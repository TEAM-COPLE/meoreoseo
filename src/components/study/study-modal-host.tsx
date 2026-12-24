import { useCallback, useEffect, useMemo, useState } from 'react';

import { useStudySubjects } from '@/hooks/use-study';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  runningSeconds,
  startStudy,
  stopStudy,
  useStudyTimer,
} from '@/lib/study-timer';
import { tagColorValue } from '@/lib/tags';

import { useNow } from './common';
import { FlightTimerModal } from './flight-timer-modal';
import { SpaceTimerModal } from './space-timer-modal';

type ModalKind = 'flight' | 'space';
type OpenRequest = { kind: ModalKind; subjectId?: string | null };

const listeners = new Set<(req: OpenRequest) => void>();

export function openFlightTimerModal(subjectId?: string | null) {
  listeners.forEach((fn) => fn({ kind: 'flight', subjectId }));
}

export function openSpaceTimerModal(subjectId?: string | null) {
  listeners.forEach((fn) => fn({ kind: 'space', subjectId }));
}

/**
 * 비행기 · 우주선 공부 타이머 모달의 단일 공통 호스트.
 * 루트 레이아웃에 1회만 마운트해 오늘/공부 탭 간 중복 마운트를 없앤다.
 */
export function StudyModalHost({ enabled }: { enabled: boolean }) {
  const [openKind, setOpenKind] = useState<ModalKind | null>(null);
  const [preferredSubjectId, setPreferredSubjectId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const handler = (req: OpenRequest) => {
      if (req.subjectId !== undefined) setPreferredSubjectId(req.subjectId);
      setOpenKind(req.kind);
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [enabled]);

  if (!enabled || !openKind) return null;

  return (
    <StudyModalHostContent
      openKind={openKind}
      preferredSubjectId={preferredSubjectId}
      onClose={() => setOpenKind(null)}
    />
  );
}

function StudyModalHostContent({
  openKind,
  preferredSubjectId,
  onClose,
}: {
  openKind: ModalKind;
  preferredSubjectId: string | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { userId } = useAuth();
  const timer = useStudyTimer();
  const subjects = useStudySubjects();
  const [busy, setBusy] = useState(false);

  const running = timer.running && !timer.running.leftAt ? timer.running : null;
  const runningMode = running ? (running.mode ?? 'normal') : null;
  const isOwnModeRunning = running !== null && runningMode === openKind;
  const isOtherModeRunning = running !== null && runningMode !== openKind;
  const isPaused = Boolean(running?.pausedAt);
  const now = useNow(isOwnModeRunning && !isPaused);

  const activeSubject = useMemo(() => {
    const subjectList = subjects.data ?? [];
    const id = isOwnModeRunning ? running.subjectId : preferredSubjectId;
    if (id) {
      const matched = subjectList.find((s) => s.id === id);
      if (matched) return matched;
    }
    // 위젯 빠른 실행(?launch=flight|space)처럼 과목이 미지정일 때는 첫 번째 과목을 자동 선택한다.
    return !isOwnModeRunning ? (subjectList[0] ?? null) : null;
  }, [isOwnModeRunning, running, preferredSubjectId, subjects.data]);

  const subjectColor = activeSubject ? tagColorValue(activeSubject.color, scheme) : theme.tint;
  const elapsedSeconds = isOwnModeRunning ? runningSeconds(running, now) : 0;
  const needsSubject = !isOwnModeRunning && !activeSubject;

  const handleStart = useCallback(async () => {
    if (!userId || busy || isOtherModeRunning || !activeSubject) return;
    setBusy(true);
    try {
      await startStudy(
        userId,
        {
          id: activeSubject.id,
          name: activeSubject.name,
          color: tagColorValue(activeSubject.color, scheme),
        },
        openKind,
      );
    } finally {
      setBusy(false);
    }
  }, [userId, busy, isOtherModeRunning, activeSubject, scheme, openKind]);

  const handleStop = useCallback(async () => {
    if (!isOwnModeRunning || busy) return;
    setBusy(true);
    try {
      await stopStudy();
    } finally {
      setBusy(false);
    }
  }, [isOwnModeRunning, busy]);

  if (openKind === 'flight') {
    return (
      <FlightTimerModal
        visible
        running={isOwnModeRunning}
        startedAt={isOwnModeRunning ? (running?.startedAt ?? null) : null}
        elapsedSeconds={elapsedSeconds}
        subjectName={isOwnModeRunning ? running.subjectName : (activeSubject?.name ?? null)}
        subjectColor={subjectColor}
        busy={busy || isOtherModeRunning || needsSubject}
        onStart={handleStart}
        onStop={handleStop}
        onClose={onClose}
      />
    );
  }

  return (
    <SpaceTimerModal
      visible
      running={isOwnModeRunning}
      startedAt={isOwnModeRunning ? (running?.startedAt ?? null) : null}
      elapsedSeconds={elapsedSeconds}
      subjectName={isOwnModeRunning ? running.subjectName : (activeSubject?.name ?? null)}
      subjectColor={subjectColor}
      busy={busy || isOtherModeRunning || needsSubject}
      onStart={handleStart}
      onStop={handleStop}
      onClose={onClose}
    />
  );
}
