import { HStack, Link, Spacer, Text } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

import { INITIAL_NOTES_WIDGET_PROPS, type NotesWidgetProps } from './types';

function NotesCompactLightWidgetLayout(props: NotesWidgetProps) {
  'widget';

  const c = {
    bg: '#FFFFFF',
    surface: '#F4F4F7',
    text: '#111114',
    textSecondary: '#6E6E7A',
    tint: '#111114',
    tintSoft: '#EFEFF4',
    onTint: '#FFFFFF',
    success: '#0E9F6E',
    warm: '#D97706',
    danger: '#DC263F',
    dangerSoft: '#FFF0F2',
  };

  const latest = props.items[0] ?? null;

  return (
    <HStack
      spacing={6}
      modifiers={[
        padding({ horizontal: 14, vertical: 10 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://notes'),
      ]}>
      <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>메모</Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'semibold' }),
          foregroundStyle(c.tint),
          padding({ horizontal: 7, vertical: 2 }),
          background(c.tintSoft),
          cornerRadius(99),
        ]}>
        {`${props.totalCount}개`}
      </Text>
      <Text
        modifiers={[
          font({ size: 12, weight: 'medium' }),
          foregroundStyle(c.textSecondary),
          lineLimit(1),
        ]}>
        {latest ? latest.title : '작성된 메모가 없어요'}
      </Text>
      <Spacer />
      <Link destination="meoreoseo://note/new">
        <Text
          modifiers={[
            font({ size: 11, weight: 'bold' }),
            foregroundStyle(c.tint),
            padding({ horizontal: 8, vertical: 4 }),
            background(c.tintSoft),
            cornerRadius(99),
          ]}>
          + 새 메모
        </Text>
      </Link>
    </HStack>
  );
}

export default createWidget<NotesWidgetProps>(
  'NotesCompactLightWidget',
  NotesCompactLightWidgetLayout,
  INITIAL_NOTES_WIDGET_PROPS,
);
