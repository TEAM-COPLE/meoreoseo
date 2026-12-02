import { Droplet, Palette, Sun } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import {
  hexToRgb,
  hsvToRgb,
  isHexColor,
  rgbToHex,
  rgbToHsv,
  TAG_COLOR_KEYS,
  tagColorValue,
} from '@/lib/tags';

const WHEEL_SIZE = 200;
const WHEEL_RADIUS = WHEEL_SIZE / 2;
const WHEEL_SLICES = 60;
const SLIDER_HEIGHT = 18;
const THUMB_SIZE = 22;

function buildWheelWedges(): { d: string; fill: string }[] {
  const wedges: { d: string; fill: string }[] = [];
  const step = 360 / WHEEL_SLICES;
  for (let i = 0; i < WHEEL_SLICES; i++) {
    const startDeg = i * step;
    // Slight 0.8deg overlap prevents anti-aliasing hairline seams between wedges
    const endDeg = (i + 1) * step + 0.8;
    const startRad = ((startDeg - 90) * Math.PI) / 180;
    const endRad = ((endDeg - 90) * Math.PI) / 180;
    const x1 = WHEEL_RADIUS + WHEEL_RADIUS * Math.cos(startRad);
    const y1 = WHEEL_RADIUS + WHEEL_RADIUS * Math.sin(startRad);
    const x2 = WHEEL_RADIUS + WHEEL_RADIUS * Math.cos(endRad);
    const y2 = WHEEL_RADIUS + WHEEL_RADIUS * Math.sin(endRad);
    const { r, g, b } = hsvToRgb(startDeg, 1, 1);
    wedges.push({
      d: `M ${WHEEL_RADIUS} ${WHEEL_RADIUS} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
      fill: rgbToHex(r, g, b),
    });
  }
  return wedges;
}

const WHEEL_WEDGES = buildWheelWedges();

function GradientSlider({
  value,
  stops,
  thumbColor,
  icon,
  accessibilityLabel,
  onDragChange,
  onChange,
}: {
  value: number; // 0 ~ 1
  stops: readonly { offset: string; color: string }[];
  thumbColor: string;
  icon: React.ReactNode;
  accessibilityLabel: string;
  onDragChange?: (dragging: boolean) => void;
  onChange: (next: number) => void;
}) {
  const [trackWidth, setTrackWidth] = useState(220);

  function handleTouch(evt: GestureResponderEvent) {
    const w = Math.max(1, trackWidth);
    const ratio = Math.max(0, Math.min(1, evt.nativeEvent.locationX / w));
    onChange(ratio);
  }

  function onLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setTrackWidth(w);
  }

  const gradId = useMemo(
    () => `grad-${accessibilityLabel.replace(/[^a-zA-Z0-9]/g, '')}`,
    [accessibilityLabel],
  );
  const clamped = Math.max(0, Math.min(1, value));
  const thumbLeft = Math.max(
    0,
    Math.min(trackWidth - THUMB_SIZE, clamped * trackWidth - THUMB_SIZE / 2),
  );

  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderIcon}>{icon}</View>
      <View
        pointerEvents="box-only"
        style={styles.sliderHitArea}
        onLayout={onLayout}
        accessibilityLabel={accessibilityLabel}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onStartShouldSetResponderCapture={() => true}
        onMoveShouldSetResponderCapture={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(evt) => {
          onDragChange?.(true);
          handleTouch(evt);
        }}
        onResponderMove={handleTouch}
        onResponderRelease={() => onDragChange?.(false)}
        onResponderTerminate={() => onDragChange?.(false)}>
        <View pointerEvents="none" style={styles.sliderTrackWrap}>
          <Svg width="100%" height={SLIDER_HEIGHT}>
            <Defs>
              <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                {stops.map((s, idx) => (
                  <Stop key={idx} offset={s.offset} stopColor={s.color} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect
              x={0}
              y={0}
              width="100%"
              height={SLIDER_HEIGHT}
              rx={SLIDER_HEIGHT / 2}
              ry={SLIDER_HEIGHT / 2}
              fill={`url(#${gradId})`}
            />
          </Svg>
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.sliderThumb,
            {
              left: thumbLeft,
              backgroundColor: thumbColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

/**
 * 컬러 휠 + 색상/채도/명도 그라데이션 슬라이더 + HEX/RGB 입력 컬러 피커.
 */
export function RgbColorWheel({
  value,
  onDragChange,
  onChange,
}: {
  /** 현재 색 (#RRGGBB 또는 기본 색 이름) */
  value: string;
  /** 휠·슬라이더 드래그 시작/종료 시 부모 스크롤 잠금용 콜백 */
  onDragChange?: (dragging: boolean) => void;
  onChange: (hex: string) => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const resolvedHex = tagColorValue(value, scheme);
  const initialRgb = hexToRgb(resolvedHex);
  const [hsv, setHsv] = useState(() => rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b));
  const [hexInput, setHexInput] = useState(resolvedHex);

  const rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const currentHex = rgbToHex(rgb.r, rgb.g, rgb.b);

  function commitHsv(next: { h: number; s: number; v: number }) {
    setHsv(next);
    const nextRgb = hsvToRgb(next.h, next.s, next.v);
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    setHexInput(nextHex);
    onChange(nextHex);
  }

  function handleWheelTouch(evt: GestureResponderEvent) {
    const dx = evt.nativeEvent.locationX - WHEEL_RADIUS;
    const dy = evt.nativeEvent.locationY - WHEEL_RADIUS;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const s = Math.max(0, Math.min(1, dist / WHEEL_RADIUS));
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    commitHsv({ h: deg % 360, s, v: hsv.v });
  }

  function handleHexChange(text: string) {
    const cleaned = text.replace(/[^#0-9a-fA-F]/g, '').toUpperCase();
    const formatted = cleaned.startsWith('#') ? cleaned.slice(0, 7) : `#${cleaned.slice(0, 6)}`;
    setHexInput(formatted);
    if (isHexColor(formatted)) {
      const parsed = hexToRgb(formatted);
      setHsv(rgbToHsv(parsed.r, parsed.g, parsed.b));
      onChange(formatted);
    }
  }

  function pickSwatch(hex: string) {
    const parsed = hexToRgb(hex);
    setHsv(rgbToHsv(parsed.r, parsed.g, parsed.b));
    setHexInput(hex);
    onChange(hex);
  }

  // Thumb position on the wheel
  const thumbAngleRad = ((hsv.h - 90) * Math.PI) / 180;
  const thumbDist = hsv.s * (WHEEL_RADIUS - 10);
  const wheelThumbX = WHEEL_RADIUS + thumbDist * Math.cos(thumbAngleRad) - THUMB_SIZE / 2;
  const wheelThumbY = WHEEL_RADIUS + thumbDist * Math.sin(thumbAngleRad) - THUMB_SIZE / 2;

  // Gradient stops for Hue / Saturation / Value sliders
  const hueRgb = hsvToRgb(hsv.h, 1, 1);
  const fullHueHex = rgbToHex(hueRgb.r, hueRgb.g, hueRgb.b);
  const grayAtV = rgbToHex(hsv.v * 255, hsv.v * 255, hsv.v * 255);
  const satEndRgb = hsvToRgb(hsv.h, 1, hsv.v);
  const satEndHex = rgbToHex(satEndRgb.r, satEndRgb.g, satEndRgb.b);
  const valEndRgb = hsvToRgb(hsv.h, hsv.s, 1);
  const valEndHex = rgbToHex(valEndRgb.r, valEndRgb.g, valEndRgb.b);

  const hueStops = [
    { offset: '0%', color: '#FF0000' },
    { offset: '17%', color: '#FFFF00' },
    { offset: '33%', color: '#00FF00' },
    { offset: '50%', color: '#00FFFF' },
    { offset: '67%', color: '#0000FF' },
    { offset: '83%', color: '#FF00FF' },
    { offset: '100%', color: '#FF0000' },
  ] as const;

  const satStops = [
    { offset: '0%', color: grayAtV },
    { offset: '100%', color: satEndHex },
  ] as const;

  const valStops = [
    { offset: '0%', color: '#0B0B10' },
    { offset: '100%', color: valEndHex },
  ] as const;

  const quickSwatches = useMemo(
    () => TAG_COLOR_KEYS.map((key) => tagColorValue(key, scheme)),
    [scheme],
  );

  return (
    <View style={styles.container}>
      {/* 컬러 휠 + 현재 색상 외곽 링 */}
      <View style={styles.wheelOuterWrap}>
        <View style={[styles.wheelRing, { borderColor: currentHex }]}>
          <View
            pointerEvents="box-only"
            style={styles.wheelBox}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onStartShouldSetResponderCapture={() => true}
            onMoveShouldSetResponderCapture={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(evt) => {
              onDragChange?.(true);
              handleWheelTouch(evt);
            }}
            onResponderMove={handleWheelTouch}
            onResponderRelease={() => onDragChange?.(false)}
            onResponderTerminate={() => onDragChange?.(false)}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width={WHEEL_SIZE} height={WHEEL_SIZE}>
                <Defs>
                  <RadialGradient id="wheelSat" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                    <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                {WHEEL_WEDGES.map((w, idx) => (
                  <Path key={idx} d={w.d} fill={w.fill} />
                ))}
                <Circle
                  cx={WHEEL_RADIUS}
                  cy={WHEEL_RADIUS}
                  r={WHEEL_RADIUS}
                  fill="url(#wheelSat)"
                />
                {hsv.v < 0.99 ? (
                  <Circle
                    cx={WHEEL_RADIUS}
                    cy={WHEEL_RADIUS}
                    r={WHEEL_RADIUS}
                    fill="#000000"
                    fillOpacity={Math.max(0, Math.min(0.92, 1 - hsv.v))}
                  />
                ) : null}
              </Svg>
            </View>
            <View
              pointerEvents="none"
              style={[
                styles.wheelThumb,
                {
                  left: wheelThumbX,
                  top: wheelThumbY,
                  backgroundColor: currentHex,
                },
              ]}
            />
          </View>
        </View>

        {/* 중앙 HEX 코드 표시 & 직접 입력 */}
        <TextInput
          value={hexInput}
          onChangeText={handleHexChange}
          autoCapitalize="characters"
          maxLength={7}
          accessibilityLabel="HEX 색상 코드"
          style={[styles.hexHeadline, { color: currentHex }]}
        />
      </View>

      {/* 색상 · 채도 · 명도 슬라이더 + RGB 수치 카드 */}
      <View
        style={[
          styles.slidersCard,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <GradientSlider
          value={hsv.h / 360}
          stops={hueStops}
          thumbColor={fullHueHex}
          icon={<Palette size={15} color={theme.textSecondary} strokeWidth={1.9} />}
          accessibilityLabel="색상 슬라이더"
          onDragChange={onDragChange}
          onChange={(ratio) => commitHsv({ ...hsv, h: ratio * 360 })}
        />
        <GradientSlider
          value={hsv.s}
          stops={satStops}
          thumbColor={currentHex}
          icon={<Droplet size={15} color={theme.textSecondary} strokeWidth={1.9} />}
          accessibilityLabel="채도 슬라이더"
          onDragChange={onDragChange}
          onChange={(ratio) => commitHsv({ ...hsv, s: ratio })}
        />
        <GradientSlider
          value={hsv.v}
          stops={valStops}
          thumbColor={currentHex}
          icon={<Sun size={15} color={theme.textSecondary} strokeWidth={1.9} />}
          accessibilityLabel="명도 슬라이더"
          onDragChange={onDragChange}
          onChange={(ratio) => commitHsv({ ...hsv, v: ratio })}
        />

        <View
          style={[
            styles.rgbReadoutRow,
            { borderTopColor: theme.border },
          ]}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.rgbTag}>
            RGB
          </ThemedText>
          <ThemedText type="smallBold" style={styles.rgbNum}>
            {rgb.r}
          </ThemedText>
          <ThemedText type="smallBold" style={styles.rgbNum}>
            {rgb.g}
          </ThemedText>
          <ThemedText type="smallBold" style={styles.rgbNum}>
            {rgb.b}
          </ThemedText>
        </View>
      </View>

      {/* 빠른 추천 색상 팔레트 (5개 x 2줄 꽉 차게 정렬) */}
      <View style={styles.swatchesWrap}>
        <ThemedText type="small" themeColor="textSecondary">
          빠른 색상
        </ThemedText>
        <View style={styles.swatchGrid}>
          {[quickSwatches.slice(0, 5), quickSwatches.slice(5, 10)].map((row, rowIdx) => (
            <View key={rowIdx} style={styles.swatchRow}>
              {row.map((hex) => {
                const active = hex.toUpperCase() === currentHex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => pickSwatch(hex)}
                    style={({ pressed }) => [
                      styles.swatchCard,
                      {
                        backgroundColor: hex,
                        borderColor: active ? theme.text : 'transparent',
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  wheelOuterWrap: {
    alignItems: 'center',
    gap: 10,
  },
  wheelRing: {
    padding: 6,
    borderRadius: Radius.full,
    borderWidth: 3.5,
  },
  wheelBox: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    borderRadius: WHEEL_RADIUS,
    overflow: 'hidden',
    position: 'relative',
  },
  wheelThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 4,
  },
  hexHeadline: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    paddingVertical: 2,
    paddingHorizontal: 10,
  },
  slidersCard: {
    borderWidth: 1,
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: 12,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sliderIcon: {
    width: 20,
    alignItems: 'center',
  },
  sliderHitArea: {
    flex: 1,
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrackWrap: {
    height: SLIDER_HEIGHT,
    borderRadius: SLIDER_HEIGHT / 2,
    overflow: 'hidden',
  },
  sliderThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    top: (28 - THUMB_SIZE) / 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  rgbReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
  },
  rgbTag: {
    fontSize: 12,
    letterSpacing: 0.6,
  },
  rgbNum: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    minWidth: 36,
    textAlign: 'center',
  },
  swatchesWrap: {
    gap: 8,
  },
  swatchGrid: {
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  swatchCard: {
    flex: 1,
    height: 30,
    borderRadius: Radius.small,
    borderWidth: 2,
  },
});
