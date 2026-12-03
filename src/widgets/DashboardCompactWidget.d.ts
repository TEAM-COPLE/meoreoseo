import type { DashboardWidgetProps } from './types';

declare const DashboardCompactWidget: {
  updateSnapshot(props: DashboardWidgetProps): void;
  reload(): void;
};

export default DashboardCompactWidget;
