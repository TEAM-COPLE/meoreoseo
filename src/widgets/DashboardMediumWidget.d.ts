import type { DashboardWidgetProps } from './types';

declare const DashboardMediumWidget: {
  updateSnapshot(props: DashboardWidgetProps): void;
  reload(): void;
};

export default DashboardMediumWidget;
