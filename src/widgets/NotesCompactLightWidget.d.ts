import type { NotesWidgetProps } from './types';

declare const NotesCompactLightWidget: {
  updateSnapshot(props: NotesWidgetProps): void;
  reload(): void;
};

export default NotesCompactLightWidget;
