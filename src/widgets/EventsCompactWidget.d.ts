import type { EventsWidgetProps } from './types';

declare const EventsCompactWidget: {
  updateSnapshot(props: EventsWidgetProps): void;
  reload(): void;
};

export default EventsCompactWidget;
