import type { DashboardWidgetProps } from './types';

declare const DashboardCompactLightWidget: {
  updateSnapshot(props: DashboardWidgetProps): void;
  reload(): void;
};

export default DashboardCompactLightWidget;
