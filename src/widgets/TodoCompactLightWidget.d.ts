import type { TodoWidgetProps } from './types';

declare const TodoCompactLightWidget: {
  updateSnapshot(props: TodoWidgetProps): void;
  reload(): void;
};

export default TodoCompactLightWidget;
