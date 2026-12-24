import type { WeeklyTimetableWidgetProps } from './types';

declare const WeeklyTimetableWidget: {
  updateSnapshot(props: WeeklyTimetableWidgetProps): void;
  updateTimeline(entries: { date: Date; props: WeeklyTimetableWidgetProps }[]): void;
  reload(): void;
};

export default WeeklyTimetableWidget;
