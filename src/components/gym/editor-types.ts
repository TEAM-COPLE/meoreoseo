import type { ComponentRef } from 'react';
import type { TextInput } from 'react-native';

import type { DraftField } from '@/lib/gym-draft';

/**
 * 같은 편집 화면을 네 곳에서 쓴다.
 * - live: 운동하면서 적기 (쉬는 시간을 재고, ✓ 한 세트를 바로 저장해 둔다)
 * - log: 지난 운동 적기
 * - edit: 저장한 기록 고치기
 * - routine: 루틴 만들기 (한 일이 아니라 목표를 적는다)
 */
export type EditorMode = 'live' | 'log' | 'edit' | 'routine';

export type CellField = DraftField | 'rpe';

/** 지금 적고 있는 칸 */
export type Cell = { exerciseKey: string; setKey: string; field: CellField };

/** 종목 카드에서 일어나는 일을 편집 화면에 알리는 함수들 */
export type EditorActions = {
  /** 칸을 눌렀다 (숫자판을 연다) */
  press: (cell: Cell) => void;
  /** 컴퓨터 자판으로 칸에 적었다 */
  type: (cell: Cell, text: string) => void;
  /** ✓ 를 눌러 완료하거나 완료를 취소한다 */
  toggle: (exerciseKey: string, setKey: string) => void;
  /** 컴퓨터에서 Enter 를 쳤다. 다음 칸으로 가고, 마지막 칸이면 세트를 완료하고 다음 세트로 간다 */
  enter: (cell: Cell) => void;
  /** 컴퓨터 자판으로 적는 칸이 생기거나(node) 사라졌다(null). Enter 로 옮겨 갈 자리를 기억한다 */
  input: (cell: Cell, node: ComponentRef<typeof TextInput> | null) => void;
  setMenu: (exerciseKey: string, setKey: string) => void;
  /** 지난번에 한 값을 그대로 넣는다 */
  copyLast: (exerciseKey: string, setKey: string) => void;
  addSet: (exerciseKey: string) => void;
  removeSet: (exerciseKey: string, setKey: string) => void;
  exerciseMenu: (exerciseKey: string) => void;
  restMenu: (exerciseKey: string) => void;
  /** 종목의 지난 기록과 하는 방법을 본다 */
  openExercise: (exercise: string) => void;
  memo: (exerciseKey: string, text: string) => void;
  /** 제안한 무게를 남은 세트에 채운다 */
  raise: (exerciseKey: string, weightKg: number) => void;
  /** 버티는 시간을 재기 시작한다. setKey 가 null 이면 그만둔다 */
  stopwatch: (exerciseKey: string, setKey: string | null) => void;
  /** 잰 시간을 세트에 적고 끝낸다 */
  stopAndSave: (exerciseKey: string, setKey: string, seconds: number) => void;
  /** 적는 칸이 숫자판에 가리지 않게 화면을 옮긴다. 화면 맨 위에서부터의 자리를 넘긴다 */
  reveal: (y: number, height: number) => void;
  /** 종목 카드의 자리. 다음 종목으로 화면을 옮길 때 쓴다 */
  layout: (exerciseKey: string, y: number) => void;
};
