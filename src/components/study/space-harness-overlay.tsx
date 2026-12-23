import { Lock, Rocket, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { GlassModalBackdrop } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import type { InterplanetaryRouteSpec } from '@/lib/space-mission';

type Props = {
  visible: boolean;
  spec: InterplanetaryRouteSpec;
  isResume: boolean;
  subjectName: string | null;
  onBuckleLock?: () => void;
  onComplete: () => void;
};

/**
 * 기존 T-N 발사 카운트다운을 대체하는 우주선 5점식 안전벨트 체결 출발 오버레이.
 * 비행기 모드의 탑승권 절취(BoardingPassTearOverlay)와 대응되는 우주선 출발 시퀀스로,
 * 좌·우 금속 하네스 클립이 중앙 회전 버클에 딸깍 체결된 뒤 궤도 이탈 분사로 진입한다.
 */
export function SpaceHarnessOverlay({
  visible,
  spec,
  isResume,
  subjectName,
  onBuckleLock,
  onComplete,
}: Props) {
  const [locked, setLocked] = useState(false);
  const [overlayOpacity] = useState(() => new Animated.Value(0));
  const [cardScale] = useState(() => new Animated.Value(0.92));
  const [cardY] = useState(() => new Animated.Value(18));
  const [strapProgress] = useState(() => new Animated.Value(0));
  const [dialRotate] = useState(() => new Animated.Value(0));
  const [lockRingScale] = useState(() => new Animated.Value(0.75));
  const [lockRingOpacity] = useState(() => new Animated.Value(0));

  const onBuckleLockRef = useRef(onBuckleLock);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onBuckleLockRef.current = onBuckleLock;
    onCompleteRef.current = onComplete;
  }, [onBuckleLock, onComplete]);

  useEffect(() => {
    if (!visible) {
      overlayOpacity.setValue(0);
      cardScale.setValue(0.92);
      cardY.setValue(18);
      strapProgress.setValue(0);
      dialRotate.setValue(0);
      lockRingScale.setValue(0.75);
      lockRingOpacity.setValue(0);
      return;
    }

    let cancelled = false;
    let activeAnim: Animated.CompositeAnimation | null = null;
    let soundTimer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = setTimeout(() => {
      if (!cancelled) setLocked(false);
    }, 0);

    // Seatbelt_Click.mp3 실제 파형 피크에 맞춘 정밀 싱크:
    // - 오디오 시작 +96ms  : 1차 "찰!" (금속 클립이 버클 하우징에 결합)
    // - 오디오 시작 +336ms : 2차 "칵!" (중앙 회전 다이얼 45° 잠금 완료, +240ms 뒤)
    const INTRO_MS = 220;
    const PAUSE_MS = 120;
    const STRAP_SLIDE_MS = 380;
    const AUDIO_LEAD_BEFORE_CONTACT_MS = 96;
    const DIAL_TURN_MS = 240;

    // 1단계: 안전벨트 카드 등장 (정확히 INTRO_MS + PAUSE_MS 소요)
    const cardEnterAnim = Animated.sequence([
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: INTRO_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(cardScale, {
          toValue: 1,
          duration: INTRO_MS,
          easing: Easing.out(Easing.back(1.15)),
          useNativeDriver: true,
        }),
        Animated.timing(cardY, {
          toValue: 0,
          duration: INTRO_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(PAUSE_MS),
    ]);

    // 2단계: 좌·우·어깨 5점식 하네스 클립이 중앙 버클로 가속 진입 → 1차 "찰!" 시점에 정확히 접촉
    const strapSlideAnim = Animated.timing(strapProgress, {
      toValue: 1,
      duration: STRAP_SLIDE_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });

    // 3단계: 중앙 회전 다이얼 45° 잠금 (240ms → 끝나는 순간이 2차 "칵!" 피크와 일치)
    const dialAnim = Animated.timing(dialRotate, {
      toValue: 1,
      duration: DIAL_TURN_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });

    // 4단계: 잠금 완료 글로우 링 펄스 + 페이드아웃
    const lockAndExitAnim = Animated.sequence([
      Animated.sequence([
        Animated.parallel([
          Animated.timing(lockRingOpacity, {
            toValue: 1,
            duration: 140,
            useNativeDriver: true,
          }),
          Animated.timing(lockRingScale, {
            toValue: 1.28,
            duration: 320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(lockRingOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(140),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    activeAnim = cardEnterAnim;
    cardEnterAnim.start(({ finished: enterDone }) => {
      if (!enterDone || cancelled) return;

      // 스트랩 슬라이드 시작 시점에 맞춰 1차 "찰!"(+96ms)이 접촉 순간(380ms)에 정확히 오도록 타이머 예약
      soundTimer = setTimeout(() => {
        soundTimer = null;
        if (!cancelled) {
          onBuckleLockRef.current?.();
        }
      }, STRAP_SLIDE_MS - AUDIO_LEAD_BEFORE_CONTACT_MS);

      activeAnim = strapSlideAnim;
      strapSlideAnim.start(({ finished: slideDone }) => {
        if (!slideDone || cancelled) return;
        activeAnim = dialAnim;
        dialAnim.start(({ finished: dialDone }) => {
          if (!dialDone || cancelled) return;
          // 2차 "칵!" (다이얼 회전 잠금 완료)
          setLocked(true);
          activeAnim = lockAndExitAnim;
          lockAndExitAnim.start(({ finished: done }) => {
            if (done && !cancelled) {
              onCompleteRef.current();
            }
          });
        });
      });
    });

    return () => {
      cancelled = true;
      clearTimeout(resetTimer);
      if (soundTimer !== null) clearTimeout(soundTimer);
      activeAnim?.stop();
    };
  }, [
    visible,
    overlayOpacity,
    cardScale,
    cardY,
    strapProgress,
    dialRotate,
    lockRingScale,
    lockRingOpacity,
  ]);

  if (!visible) return null;

  const leftClipX = strapProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-34, 0],
  });
  const rightClipX = strapProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [34, 0],
  });
  const topStrapY = strapProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-22, 0],
  });
  const dialSpin = dialRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  return (
    <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
      <GlassModalBackdrop />
      <Animated.View
        style={[
          styles.card,
          {
            borderColor: locked ? 'rgba(56, 189, 248, 0.58)' : 'rgba(148, 163, 184, 0.24)',
            transform: [{ translateY: cardY }, { scale: cardScale }],
          },
        ]}>
        {/* 상단 미션 헤더 */}
        <View style={styles.headerRow}>
          <View style={styles.badgePill}>
            <Rocket size={12} color="#38BDF8" strokeWidth={2.2} />
            <ThemedText style={styles.badgeText}>
              {spec.missionCode} · DISCOVERY OV-103
            </ThemedText>
          </View>
          <ThemedText style={styles.routeSub}>
            {spec.origin === 'earth' ? '지구 저궤도(LEO)' : `${spec.originBody.name} 궤도`} →{' '}
            {spec.destBody.name}
          </ThemedText>
        </View>

        {/* 5점식 우주선 안전벨트 애니메이션 영역 */}
        <View style={styles.harnessStage}>
          {/* 상단 어깨 하네스 스트랩 2줄 */}
          <Animated.View
            style={[
              styles.harnessLayer,
              { transform: [{ translateY: topStrapY }] },
            ]}>
            <Svg width={220} height={150} viewBox="0 0 220 150">
              {/* 좌측 어깨 스트랩 */}
              <Path
                d="M 48 6 L 78 6 L 103 62 L 85 68 Z"
                fill="#1E3A8A"
                stroke="#3B82F6"
                strokeWidth={1.2}
              />
              {/* 우측 어깨 스트랩 */}
              <Path
                d="M 172 6 L 142 6 L 117 62 L 135 68 Z"
                fill="#1E3A8A"
                stroke="#3B82F6"
                strokeWidth={1.2}
              />
              {/* 금속 텅 (어깨) */}
              <Rect x={88} y={58} width={16} height={14} rx={3} fill="#CBD5E1" />
              <Rect x={116} y={58} width={16} height={14} rx={3} fill="#CBD5E1" />
            </Svg>
          </Animated.View>

          {/* 좌측 허리 스트랩 + 금속 버클 텅 */}
          <Animated.View
            style={[
              styles.harnessLayer,
              { transform: [{ translateX: leftClipX }] },
            ]}>
            <Svg width={220} height={150} viewBox="0 0 220 150">
              <Rect
                x={6}
                y={66}
                width={66}
                height={20}
                rx={4}
                fill="#1E3A8A"
                stroke="#3B82F6"
                strokeWidth={1.2}
              />
              <Line x1={16} y1={72} x2={64} y2={72} stroke="#60A5FA" strokeWidth={1} strokeDasharray="3 3" />
              <Line x1={16} y1={80} x2={64} y2={80} stroke="#60A5FA" strokeWidth={1} strokeDasharray="3 3" />
              <Path
                d="M 70 68 L 94 70 L 94 82 L 70 84 Z"
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth={1}
              />
              <Circle cx={84} cy={76} r={2.5} fill="#0F172A" />
            </Svg>
          </Animated.View>

          {/* 우측 허리 스트랩 + 금속 버클 텅 */}
          <Animated.View
            style={[
              styles.harnessLayer,
              { transform: [{ translateX: rightClipX }] },
            ]}>
            <Svg width={220} height={150} viewBox="0 0 220 150">
              <Rect
                x={148}
                y={66}
                width={66}
                height={20}
                rx={4}
                fill="#1E3A8A"
                stroke="#3B82F6"
                strokeWidth={1.2}
              />
              <Line x1={156} y1={72} x2={204} y2={72} stroke="#60A5FA" strokeWidth={1} strokeDasharray="3 3" />
              <Line x1={156} y1={80} x2={204} y2={80} stroke="#60A5FA" strokeWidth={1} strokeDasharray="3 3" />
              <Path
                d="M 150 68 L 126 70 L 126 82 L 150 84 Z"
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth={1}
              />
              <Circle cx={136} cy={76} r={2.5} fill="#0F172A" />
            </Svg>
          </Animated.View>

          {/* 하단 고정 스트랩 + 중앙 회전식 퀵릴리즈 버클 */}
          <View style={styles.harnessLayer}>
            <Svg width={220} height={150} viewBox="0 0 220 150">
              <Rect
                x={99}
                y={96}
                width={22}
                height={48}
                rx={4}
                fill="#172554"
                stroke="#3B82F6"
                strokeWidth={1.2}
              />
              {/* 버클 하우징 */}
              <Circle
                cx={110}
                cy={76}
                r={27}
                fill="#0F172A"
                stroke={locked ? '#38BDF8' : '#475569'}
                strokeWidth={2.5}
              />
              <Circle
                cx={110}
                cy={76}
                r={21}
                fill="#1E293B"
                stroke={locked ? '#7DD3FC' : '#64748B'}
                strokeWidth={1.2}
              />
            </Svg>
          </View>

          {/* 잠금 시 블루 글로우 링 펄스 */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lockRing,
              {
                opacity: lockRingOpacity,
                transform: [{ scale: lockRingScale }],
              },
            ]}
          />

          {/* 중앙 회전 다이얼 */}
          <Animated.View
            style={[
              styles.dialWrap,
              { transform: [{ rotate: dialSpin }] },
            ]}>
            <Svg width={44} height={44} viewBox="0 0 44 44">
              <G>
                <Circle cx={22} cy={22} r={16} fill={locked ? '#1D4ED8' : '#334155'} />
                <Rect x={19} y={8} width={6} height={28} rx={3} fill="#E2E8F0" />
                <Circle cx={22} cy={22} r={5} fill="#0F172A" />
                <Circle cx={22} cy={22} r={2.4} fill={locked ? '#38BDF8' : '#94A3B8'} />
              </G>
            </Svg>
          </Animated.View>
        </View>

        {/* 체결 상태 안내 */}
        <View style={styles.statusBlock}>
          <View style={styles.statusTitleRow}>
            {locked ? (
              <ShieldCheck size={17} color="#38BDF8" strokeWidth={2.2} />
            ) : (
              <Lock size={16} color="#94A3B8" strokeWidth={2.1} />
            )}
            <ThemedText
              type="default"
              style={[
                styles.statusTitle,
                { color: locked ? '#7DD3FC' : '#FFFFFF' },
              ]}>
              {locked
                ? isResume
                  ? '안전벨트 체결 완료 · 순항 재개'
                  : '안전벨트 체결 완료 · 궤도 출발'
                : '5점식 안전벨트 체결 중…'}
            </ThemedText>
          </View>
          <ThemedText type="small" style={styles.statusSub}>
            {locked
              ? 'CREW HARNESS LOCKED · GO FOR ORBITAL BURN'
              : subjectName
                ? `${subjectName} · 궤도 이탈 점화 시퀀스 준비`
                : 'SECURING 5-POINT SPACECRAFT HARNESS'}
          </ThemedText>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 60,
    backgroundColor: 'rgba(4, 7, 15, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.large + 2,
    borderWidth: 1.2,
    backgroundColor: '#0A101E',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    alignItems: 'center',
    gap: Spacing.three,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  headerRow: {
    alignItems: 'center',
    gap: 5,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.36)',
  },
  badgeText: {
    color: '#BAE6FD',
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  routeSub: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  harnessStage: {
    width: 220,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  harnessLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialWrap: {
    position: 'absolute',
    top: 54,
    left: 88,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockRing: {
    position: 'absolute',
    top: 44,
    left: 78,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
  },
  statusBlock: {
    alignItems: 'center',
    gap: 4,
  },
  statusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
  },
  statusSub: {
    color: '#94A3B8',
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
});
