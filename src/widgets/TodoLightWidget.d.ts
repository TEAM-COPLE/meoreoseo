import type { TodoWidgetProps } from './types';

declare const TodoLightWidget: {
  updateSnapshot(props: TodoWidgetProps): void;
  reload(): void;
};

export default TodoLightWidget;
