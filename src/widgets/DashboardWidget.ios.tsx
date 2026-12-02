import { Button, HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  padding,
  strikethrough,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { INITIAL_DASHBOARD_WIDGET_PROPS, type DashboardWidgetProps } from './types';

function DashboardWidgetLayout(props: DashboardWidgetProps, environment: WidgetEnvironment) {
  'widget';

  const isDark = (environment.colorScheme ?? props.colorScheme) === 'dark';
  const c = isDark
    ? {
        bg: '#1F1E2E',
        surface: '#2B2A40',
        text: '#F5F5FA',
        textSecondary: '#8F8FA8',
        tint: '#9B8AFB',
        tintSoft: '#282447',
        success: '#4ADE80',
        warm: '#F5A623',
        danger: '#FF7B8B',
      }
    : {
        bg: '#FFFFFF',
        surface: '#F4F5FA',
        text: '#171626',
        textSecondary: '#6B6C84',
        tint: '#6354EA',
        tintSoft: '#EEECFD',
        success: '#0E9F6E',
        warm: '#D9820B',
        danger: '#D92D46',
      };

  const firstRoutine = props.routines.find((r) => !r.done) ?? props.routines[0] ?? null;
  const firstHabit = props.habits.find((h) => !h.done) ?? props.habits[0] ?? null;
  const isLarge = environment.widgetFamily === 'systemLarge';

  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        padding({ all: 12 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://'),
      ]}>
      <Link destination="meoreoseo://">
        <HStack spacing={6}>
          <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>
            {`멀어서 · ${props.dateLabel}`}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ size: 10, weight: 'semibold' }),
              foregroundStyle(c.tint),
              padding({ horizontal: 7, vertical: 2 }),
              background(c.tintSoft),
              cornerRadius(99),
            ]}>
            {`루틴 ${props.routineDoneCount}/${props.routineTotalCount} · 할 일 ${props.todoPendingCount}`}
          </Text>
        </HStack>
      </Link>

      {/* 1. 하루 루틴 */}
      {firstRoutine ? (
        <Button
          target={`toggle-routine:${firstRoutine.id}`}
          onPress={() => {
            const nextRoutines = props.routines.map((r) =>
              r.id === firstRoutine.id ? { ...r, done: !r.done } : r,
            );
            const delta = firstRoutine.done ? -1 : 1;
            return {
              routineDoneCount: Math.max(0, props.routineDoneCount + delta),
              routines: nextRoutines,
            };
          }}
          modifiers={[buttonStyle('plain')]}>
          <HStack
            spacing={8}
            modifiers={[
              padding({ horizontal: 10, vertical: 7 }),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              background(c.surface),
              cornerRadius(10),
            ]}>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.warm)]}>
              {`루틴 (${props.routineDoneCount}/${props.routineTotalCount})`}
            </Text>
            <Text
              modifiers={[
                font({ size: 12, weight: 'medium' }),
                foregroundStyle(firstRoutine.done ? c.textSecondary : c.text),
                strikethrough({ isActive: firstRoutine.done, pattern: 'solid' }),
              ]}>
              {`${firstRoutine.done ? '✓' : '○'} ${firstRoutine.timeLabel} ${firstRoutine.title}`}
            </Text>
            <Spacer />
          </HStack>
        </Button>
      ) : (
        <Link destination="meoreoseo://routines">
          <HStack
            spacing={8}
            modifiers={[
              padding({ horizontal: 10, vertical: 7 }),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              background(c.surface),
              cornerRadius(10),
            ]}>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.warm)]}>
              루틴
            </Text>
            <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
              오늘 루틴 없음
            </Text>
            <Spacer />
          </HStack>
        </Link>
      )}

      {/* 2. 할 일 */}
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[
          padding({ horizontal: 10, vertical: 7 }),
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          background(c.surface),
          cornerRadius(10),
        ]}>
        <Link destination="meoreoseo://todos">
          <HStack>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.tint)]}>
              할 일
            </Text>
            <Spacer />
            <Text modifiers={[font({ size: 10 }), foregroundStyle(c.textSecondary)]}>
              {`${props.todoPendingCount}개 남음`}
            </Text>
          </HStack>
        </Link>
        {props.todos.length === 0 ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
            남은 할 일이 없어요
          </Text>
        ) : (
          props.todos.slice(0, isLarge ? 2 : 1).map((todo) => (
            <Button
              key={todo.id}
              target={`toggle-todo:${todo.id}`}
              onPress={() => {
                const nextTodos = props.todos.map((item) =>
                  item.id === todo.id ? { ...item, done: !item.done } : item,
                );
                const delta = todo.done ? 1 : -1;
                return {
                  todoPendingCount: Math.max(0, props.todoPendingCount + delta),
                  todos: nextTodos,
                };
              }}
              modifiers={[buttonStyle('plain')]}>
              <HStack spacing={6}>
                <Text
                  modifiers={[
                    font({ size: 12, weight: 'bold' }),
                    foregroundStyle(todo.done ? c.tint : c.textSecondary),
                  ]}>
                  {todo.done ? '☑' : '☐'}
                </Text>
                <Text
                  modifiers={[
                    font({ size: 12, weight: 'medium' }),
                    foregroundStyle(todo.done ? c.textSecondary : c.text),
                    strikethrough({ isActive: todo.done, pattern: 'solid' }),
                  ]}>
                  {todo.title}
                </Text>
                <Spacer />
              </HStack>
            </Button>
          ))
        )}
      </VStack>

      {/* 3. 일정 */}
      <Link destination="meoreoseo://calendar">
        <HStack
          spacing={8}
          modifiers={[
            padding({ horizontal: 10, vertical: 7 }),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            background(c.surface),
            cornerRadius(10),
          ]}>
          <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.warm)]}>
            {`일정 (${props.eventCount})`}
          </Text>
          <Text
            modifiers={[
              font({ size: 12, weight: 'medium' }),
              foregroundStyle(props.events.length > 0 ? c.text : c.textSecondary),
            ]}>
            {props.events.length > 0
              ? `${props.events[0].timeLabel} ${props.events[0].title}`
              : '오늘 일정 없음'}
          </Text>
          <Spacer />
        </HStack>
      </Link>

      {/* 4. 공부 타이머 */}
      {isLarge ? (
        <Link destination="meoreoseo://study">
          <HStack
            spacing={8}
            modifiers={[
              padding({ horizontal: 10, vertical: 7 }),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              background(c.surface),
              cornerRadius(10),
            ]}>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.tint)]}>
              공부
            </Text>
            <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(c.text)]}>
              {props.studyDurationLabel}
            </Text>
            <Spacer />
            <Text
              modifiers={[
                font({ size: 10, weight: 'semibold' }),
                foregroundStyle(props.studyIsGoalMet ? c.success : c.textSecondary),
              ]}>
              {props.studyGoalLabel}
            </Text>
          </HStack>
        </Link>
      ) : null}

      {/* 5. 습관 */}
      {isLarge ? (
        firstHabit ? (
          <Button
            target={`toggle-habit:${firstHabit.id}`}
            onPress={() => {
              const nextHabits = props.habits.map((item) => {
                if (item.id !== firstHabit.id) return item;
                const nextDone = !item.done;
                return {
                  ...item,
                  done: nextDone,
                  streak: nextDone ? item.streak + 1 : Math.max(0, item.streak - 1),
                };
              });
              const delta = firstHabit.done ? -1 : 1;
              return {
                habitDoneCount: Math.max(0, props.habitDoneCount + delta),
                habits: nextHabits,
              };
            }}
            modifiers={[buttonStyle('plain')]}>
            <HStack
              spacing={8}
              modifiers={[
                padding({ horizontal: 10, vertical: 7 }),
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                background(c.surface),
                cornerRadius(10),
              ]}>
              <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.success)]}>
                {`습관 (${props.habitDoneCount}/${props.habitTotalCount})`}
              </Text>
              <Text
                modifiers={[
                  font({ size: 12, weight: 'medium' }),
                  foregroundStyle(firstHabit.done ? c.textSecondary : c.text),
                  strikethrough({ isActive: firstHabit.done, pattern: 'solid' }),
                ]}>
                {`${firstHabit.done ? '✓' : '○'} ${firstHabit.name}`}
              </Text>
              <Spacer />
            </HStack>
          </Button>
        ) : (
          <Link destination="meoreoseo://habits">
            <HStack
              spacing={8}
              modifiers={[
                padding({ horizontal: 10, vertical: 7 }),
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                background(c.surface),
                cornerRadius(10),
              ]}>
              <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.success)]}>
                습관
              </Text>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
                등록된 습관 없음
              </Text>
              <Spacer />
            </HStack>
          </Link>
        )
      ) : null}

      {/* 6. 가계부 */}
      {isLarge ? (
        <Link destination="meoreoseo://money">
          <HStack
            spacing={8}
            modifiers={[
              padding({ horizontal: 10, vertical: 7 }),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              background(c.surface),
              cornerRadius(10),
            ]}>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.danger)]}>
              가계부
            </Text>
            <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(c.text)]}>
              {`이번 달 ${props.moneyMonthExpenseLabel}`}
            </Text>
            <Spacer />
            <Text modifiers={[font({ size: 10 }), foregroundStyle(c.textSecondary)]}>
              {`오늘 ${props.moneyTodayExpenseLabel}`}
            </Text>
          </HStack>
        </Link>
      ) : null}
    </VStack>
  );
}

export default createWidget<DashboardWidgetProps>(
  'DashboardWidget',
  DashboardWidgetLayout,
  INITIAL_DASHBOARD_WIDGET_PROPS,
);
