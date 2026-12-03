import type { StudyWidgetProps } from './types';

declare const StudyCompactLightWidget: {
  updateSnapshot(props: StudyWidgetProps): void;
  reload(): void;
};

export default StudyCompactLightWidget;
