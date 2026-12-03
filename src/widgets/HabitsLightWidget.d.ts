import type { HabitsWidgetProps } from './types';

declare const HabitsLightWidget: {
  updateSnapshot(props: HabitsWidgetProps): void;
  reload(): void;
};

export default HabitsLightWidget;
