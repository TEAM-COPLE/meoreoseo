import type { WeeklyTimetableWidgetProps } from './types';

declare const WeeklyTimetableWidget: {
  updateSnapshot(props: WeeklyTimetableWidgetProps): void;
  reload(): void;
};

export default WeeklyTimetableWidget;
