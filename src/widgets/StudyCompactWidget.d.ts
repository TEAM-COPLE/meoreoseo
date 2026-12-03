import type { StudyWidgetProps } from './types';

declare const StudyCompactWidget: {
  updateSnapshot(props: StudyWidgetProps): void;
  reload(): void;
};

export default StudyCompactWidget;
