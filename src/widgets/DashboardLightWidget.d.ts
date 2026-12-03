import type { DashboardWidgetProps } from './types';

declare const DashboardLightWidget: {
  updateSnapshot(props: DashboardWidgetProps): void;
  reload(): void;
};

export default DashboardLightWidget;
