import type { StudyWidgetProps } from './types';

declare const StudyWidget: {
  updateSnapshot(props: StudyWidgetProps): void;
  reload(): void;
};

export default StudyWidget;
