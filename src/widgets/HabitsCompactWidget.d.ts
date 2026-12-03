import type { HabitsWidgetProps } from './types';

declare const HabitsCompactWidget: {
  updateSnapshot(props: HabitsWidgetProps): void;
  reload(): void;
};

export default HabitsCompactWidget;
