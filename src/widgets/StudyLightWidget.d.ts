import type { StudyWidgetProps } from './types';

declare const StudyLightWidget: {
  updateSnapshot(props: StudyWidgetProps): void;
  reload(): void;
};

export default StudyLightWidget;
