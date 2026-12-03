import type { RoutinesWidgetProps } from './types';

declare const RoutinesCompactWidget: {
  updateSnapshot(props: RoutinesWidgetProps): void;
  reload(): void;
};

export default RoutinesCompactWidget;
