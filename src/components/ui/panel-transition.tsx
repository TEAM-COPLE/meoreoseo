import {
  Children,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useThemeMode } from '@/hooks/use-theme';

type Direction = -1 | 0 | 1;

type Props = PropsWithChildren<{
  /** 값이 바뀔 때마다 전환 애니메이션을 재생한다. */
  transitionKey: string | number;
  /**
   * 탭 순서를 넘기면 모바일에서 이전 탭 ↔ 다음 탭 방향을 자동 계산해
   * 좌/우 방향성 슬라이드 + 스프링 애니메이션을 재생한다.
   */
  orderedKeys?: readonly (string | number)[];
  /** true 면 직계 자식 카드들을 짧은 간격으로 순차 등장시킨다. */
  staggerChildren?: boolean;
  /** true 면 최초 마운트 시에도 애니메이션을 재생한다(기본 false: 화면 초기 등장과 중복 방지). */
  animateOnMount?: boolean;
  style?: StyleProp<ViewStyle>;
}>;

const MOBILE_SPRING = {
  damping: 24,
  stiffness: 320,
  mass: 0.78,
} as const;

/**
 * 서브 탭·필터 전환 애니메이션 컨테이너.
 * - 웹: CSS 순차 올라오기 + 페이드
 * - 모바일(iOS/Android): Reanimated UI 스레드 기반 방향성 슬라이드 + 미세 스케일 스프링
 */
export function PanelTransition({
  transitionKey,
  orderedKeys,
  staggerChildren = false,
  animateOnMount = false,
  style,
  children,
}: Props) {
  const { isGlass } = useThemeMode();
  const [prevKey, setPrevKey] = useState(transitionKey);
  const [hasSwitched, setHasSwitched] = useState(animateOnMount);
  const [direction, setDirection] = useState<Direction>(0);

  if (transitionKey !== prevKey) {
    let nextDir: Direction = 0;
    if (orderedKeys && orderedKeys.length > 0) {
      const prevIdx = orderedKeys.indexOf(prevKey);
      const nextIdx = orderedKeys.indexOf(transitionKey);
      if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
        nextDir = nextIdx > prevIdx ? 1 : -1;
      }
    }
    setPrevKey(transitionKey);
    setHasSwitched(true);
    setDirection(nextDir);
  }

  const shouldAnimate = hasSwitched;

  if (Platform.OS === 'web') {
    const animName = isGlass
      ? 'meoreoseo-stagger-enter-glass'
      : 'meoreoseo-stagger-enter';
    const animDuration = isGlass ? '260ms' : '320ms';

    if (shouldAnimate && staggerChildren) {
      return (
        <View key={String(transitionKey)} style={style}>
          {Children.toArray(children).map((child, idx) => (
            <View
              key={idx}
              style={
                {
                  animationName: animName,
                  animationDuration: animDuration,
                  animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  animationDelay: `${Math.min(idx, 5) * 45}ms`,
                  animationFillMode: 'backwards',
                } as unknown as ViewStyle
              }>
              {child}
            </View>
          ))}
        </View>
      );
    }

    return (
      <View
        key={String(transitionKey)}
        style={[
          style,
          shouldAnimate
            ? ({
                animationName: animName,
                animationDuration: animDuration,
                animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                animationFillMode: 'backwards',
              } as unknown as ViewStyle)
            : null,
        ]}>
        {children}
      </View>
    );
  }

  if (!shouldAnimate) {
    return <View style={style}>{children}</View>;
  }

  return (
    <MobilePanelMotion
      transitionKey={transitionKey}
      direction={direction}
      staggerChildren={staggerChildren}
      style={style}>
      {children}
    </MobilePanelMotion>
  );
}

function MobilePanelMotion({
  transitionKey,
  direction,
  staggerChildren,
  style,
  children,
}: PropsWithChildren<{
  transitionKey: string | number;
  direction: Direction;
  staggerChildren: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const opacity = useSharedValue(0);
  const translateX = useSharedValue(direction * 22);
  const translateY = useSharedValue(direction === 0 ? 10 : 0);
  const scale = useSharedValue(direction === 0 ? 0.98 : 0.986);

  useEffect(() => {
    opacity.set(0);
    translateX.set(direction * 22);
    translateY.set(direction === 0 ? 10 : 0);
    scale.set(direction === 0 ? 0.98 : 0.986);

    opacity.set(
      withTiming(1, {
        duration: 210,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );
    translateX.set(withSpring(0, MOBILE_SPRING));
    translateY.set(withSpring(0, MOBILE_SPRING));
    scale.set(withSpring(1, MOBILE_SPRING));
  }, [transitionKey, direction, opacity, translateX, translateY, scale]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: translateX.get() },
      { translateY: translateY.get() },
      { scale: scale.get() },
    ],
  }));

  if (staggerChildren) {
    return (
      <Animated.View style={[style, containerStyle]}>
        {Children.toArray(children).map((child, idx) => (
          <MobileStaggerChild key={`${String(transitionKey)}-${idx}`} index={idx}>
            {child}
          </MobileStaggerChild>
        ))}
      </Animated.View>
    );
  }

  return <Animated.View style={[style, containerStyle]}>{children}</Animated.View>;
}

function MobileStaggerChild({
  index,
  children,
}: PropsWithChildren<{ index: number }>) {
  const delay = Math.min(index, 5) * 32;
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(8);

  useEffect(() => {
    opacity.set(
      withDelay(
        delay,
        withTiming(1, { duration: 190, easing: Easing.out(Easing.cubic) }),
      ),
    );
    translateY.set(withDelay(delay, withSpring(0, MOBILE_SPRING)));
  }, [delay, opacity, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}
