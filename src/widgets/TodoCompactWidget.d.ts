import type { TodoWidgetProps } from './types';

declare const TodoCompactWidget: {
  updateSnapshot(props: TodoWidgetProps): void;
  reload(): void;
};

export default TodoCompactWidget;
