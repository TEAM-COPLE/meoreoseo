import type { TimetableWidgetProps } from './types';

declare const TimetableWidget: {
  updateSnapshot(props: TimetableWidgetProps): void;
  updateTimeline(entries: { date: Date; props: TimetableWidgetProps }[]): void;
  reload(): void;
};

export default TimetableWidget;
