import { HStack, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  padding,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { INITIAL_STUDY_WIDGET_PROPS, type StudyWidgetProps } from './types';

function StudyWidgetLayout(props: StudyWidgetProps, environment: WidgetEnvironment) {
  'widget';

  const fallback = {
    bg: '#0A0A0BFF',
    surface: '#18181DFF',
    headerBg: '#00000000',
    checkEmpty: '#FFFFFF33',
    text: '#FFFFFF',
    textSecondary: '#A1A1AA',
    tint: '#F4F4F5',
    tintSoft: '#27272EFF',
    onTint: '#09090B',
    success: '#4ADE80',
    warm: '#FCD34D',
    danger: '#FF7B89',
    dangerSoft: '#3B151BFF',
  };
  const c =
    (props.useSystemTheme && environment?.colorScheme === 'light'
      ? props.themeLight
      : props.themeDark) ?? fallback;

  const isSmall = environment.widgetFamily === 'systemSmall';

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://study'),
      ]}>
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(c.text)]}>
          공부 타이머
        </Text>
        <Spacer />
        {props.streakDays > 0 ? (
          <Text
            modifiers={[
              font({ size: 10, weight: 'bold' }),
              foregroundStyle(c.warm),
              padding({ horizontal: 7, vertical: 3 }),
              background(c.surface),
              cornerRadius(99),
            ]}>
            {`🔥 ${props.streakDays}일`}
          </Text>
        ) : null}
        {!isSmall ? (
          <Link destination="meoreoseo://study">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 9, vertical: 4 }),
                background(c.tintSoft),
                cornerRadius(8),
              ]}>
              ▶ 시작
            </Text>
          </Link>
        ) : null}
      </HStack>

      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[
          padding({ all: 10 }),
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          background(c.surface),
          cornerRadius(12),
        ]}>
        <HStack spacing={6}>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(c.textSecondary)]}>
            {`${props.dateLabel} 집중`}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ size: 11, weight: 'semibold' }),
              foregroundStyle(props.isGoalMet ? c.success : c.textSecondary),
            ]}>
            {props.goalLabel}
          </Text>
        </HStack>
        <Text
          modifiers={[
            font({ size: isSmall ? 18 : 20, weight: 'bold' }),
            foregroundStyle(props.isGoalMet ? c.success : c.text),
          ]}>
          {props.todayDurationLabel}
        </Text>
        {props.goalProgress >= 0 ? (
          <ProgressView
            value={props.goalProgress}
            modifiers={[tint(props.isGoalMet ? c.success : c.tint)]}
          />
        ) : null}
      </VStack>

      {!isSmall ? (
        <HStack spacing={6}>
          <Link destination="meoreoseo://study?launch=flight">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 8, vertical: 5 }),
                frame({ maxWidth: Infinity }),
                background(c.tintSoft),
                cornerRadius(8),
              ]}>
              ✈️ 비행기
            </Text>
          </Link>
          <Link destination="meoreoseo://study?launch=space">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 8, vertical: 5 }),
                frame({ maxWidth: Infinity }),
                background(c.tintSoft),
                cornerRadius(8),
              ]}>
              🚀 우주선
            </Text>
          </Link>
        </HStack>
      ) : null}

      {environment.widgetFamily === 'systemLarge' ? (
        <VStack
          alignment="leading"
          spacing={5}
          modifiers={[
            padding({ all: 10 }),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            background(c.surface),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.tint)]}>
            오늘 공부한 과목
          </Text>
          {props.topSubjects.length === 0 ? (
            <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
              아직 오늘 기록이 없어요. 타이머를 시작해 보세요!
            </Text>
          ) : (
            props.topSubjects.slice(0, 3).map((subj) => (
              <HStack key={subj.name} spacing={6}>
                <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(c.text)]}>
                  {subj.name}
                </Text>
                <Spacer />
                <Text
                  modifiers={[
                    font({ size: 12, weight: 'bold' }),
                    foregroundStyle(c.textSecondary),
                  ]}>
                  {subj.durationLabel}
                </Text>
              </HStack>
            ))
          )}
        </VStack>
      ) : null}
    </VStack>
  );
}

export default createWidget<StudyWidgetProps>(
  'StudyWidget',
  StudyWidgetLayout,
  INITIAL_STUDY_WIDGET_PROPS,
);
