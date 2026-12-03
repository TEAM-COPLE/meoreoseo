import type { NotesWidgetProps } from './types';

declare const NotesLightWidget: {
  updateSnapshot(props: NotesWidgetProps): void;
  reload(): void;
};

export default NotesLightWidget;
