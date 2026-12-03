import type { EventsWidgetProps } from './types';

declare const EventsLightWidget: {
  updateSnapshot(props: EventsWidgetProps): void;
  reload(): void;
};

export default EventsLightWidget;
