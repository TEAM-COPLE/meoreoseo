import type { WorkoutsWidgetProps } from './types';

declare const WorkoutsWidget: {
  updateSnapshot(props: WorkoutsWidgetProps): void;
  reload(): void;
};

export default WorkoutsWidget;
