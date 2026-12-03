import type { RoutinesWidgetProps } from './types';

declare const RoutinesLightWidget: {
  updateSnapshot(props: RoutinesWidgetProps): void;
  reload(): void;
};

export default RoutinesLightWidget;
