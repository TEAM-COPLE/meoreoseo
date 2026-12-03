import type { NotesWidgetProps } from './types';

declare const NotesCompactWidget: {
  updateSnapshot(props: NotesWidgetProps): void;
  reload(): void;
};

export default NotesCompactWidget;
