import type { RoutinesWidgetProps } from './types';

declare const RoutinesWidget: {
  updateSnapshot(props: RoutinesWidgetProps): void;
  reload(): void;
};

export default RoutinesWidget;
