import type { TimetableWidgetProps } from './types';

export default {
  updateSnapshot(_props: TimetableWidgetProps) {},
  updateTimeline(_entries: { date: Date; props: TimetableWidgetProps }[]) {},
  reload() {},
};
