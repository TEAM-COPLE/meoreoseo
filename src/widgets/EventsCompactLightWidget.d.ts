import type { EventsWidgetProps } from './types';

declare const EventsCompactLightWidget: {
  updateSnapshot(props: EventsWidgetProps): void;
  reload(): void;
};

export default EventsCompactLightWidget;
