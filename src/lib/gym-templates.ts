import type { GymExercise, GymSet } from './gym';
import { builtInExercise } from './gym-exercises';
import type { GymRoutineValues } from './gym-store';

/**
 * 처음 쓰는 사람이 바로 골라 쓸 수 있는 루틴 묶음.
 * 무게는 사람마다 다르므로 비워 두고, 종목·세트 수·횟수·쉬는 시간만 정해 준다.
 * 가져온 뒤에는 내 루틴이 되어 마음대로 고칠 수 있다.
 */

type TemplateExercise = { key: string; count: number; set: GymSet; rest: number };

export type GymTemplate = {
  id: string;
  /** 루틴 묶음(폴더) 이름으로도 쓴다 */
  name: string;
  frequency: string;
  description: string;
  days: readonly {
    name: string;
    /** 추천 요일 (0=일 … 6=토) */
    weekdays: readonly number[];
    exercises: readonly TemplateExercise[];
  }[];
};

/** 횟수로 하는 종목. 예: 3세트 × 8~12회, 2분 쉬기 */
function reps(key: string, count: number, min: number, max: number, rest: number): TemplateExercise {
  return { key, count, rest, set: max > min ? { reps: min, repsMax: max } : { reps: min } };
}

/** 버티거나 이어서 하는 종목. 예: 플랭크 3세트 × 40초 */
function time(key: string, count: number, seconds: number, rest: number): TemplateExercise {
  return { key, count, rest, set: { seconds } };
}

export const GYM_TEMPLATES: readonly GymTemplate[] = [
  {
    id: 'full-body',
    name: '처음 시작하는 전신 운동',
    frequency: '주 2~3회',
    description:
      '머신과 가벼운 덤벨 위주라 처음 헬스장에 가는 사람에게 좋아요. A와 B를 번갈아 하고, 하루 이상 쉬었다가 다음 운동을 해요.',
    days: [
      {
        name: '전신 A',
        weekdays: [1, 5],
        exercises: [
          reps('leg-press', 3, 10, 12, 90),
          reps('chest-press-machine', 3, 10, 12, 90),
          reps('lat-pulldown', 3, 10, 12, 90),
          reps('shoulder-press-machine', 3, 10, 12, 90),
          reps('leg-curl', 3, 12, 15, 60),
          time('plank', 3, 30, 60),
        ],
      },
      {
        name: '전신 B',
        weekdays: [3],
        exercises: [
          reps('goblet-squat', 3, 10, 12, 90),
          reps('dumbbell-bench-press', 3, 10, 12, 90),
          reps('seated-cable-row', 3, 10, 12, 90),
          reps('dumbbell-romanian-deadlift', 3, 10, 12, 90),
          reps('lateral-raise', 3, 12, 15, 60),
          reps('leg-raise', 3, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'five-by-five',
    name: '5×5 근력 프로그램',
    frequency: '주 3회',
    description:
      '스쿼트·벤치·데드리프트를 무겁게 5회씩 5세트 해요. 다섯 세트를 모두 채우면 다음번에 2.5~5kg 올려요. 바벨 자세를 익힌 뒤에 시작하는 게 좋아요.',
    days: [
      {
        name: '5×5 A',
        weekdays: [1, 5],
        exercises: [
          reps('squat', 5, 5, 5, 180),
          reps('bench-press', 5, 5, 5, 180),
          reps('row', 5, 5, 5, 180),
        ],
      },
      {
        name: '5×5 B',
        weekdays: [3],
        exercises: [
          reps('squat', 5, 5, 5, 180),
          reps('shoulder-press', 5, 5, 5, 180),
          reps('deadlift', 1, 5, 5, 180),
        ],
      },
    ],
  },
  {
    id: 'upper-lower',
    name: '상체·하체 2분할',
    frequency: '주 4회',
    description:
      '상체와 하체를 나눠 일주일에 두 번씩 해요. 부위마다 자주 자극할 수 있어서 근육을 키우기 좋아요.',
    days: [
      {
        name: '상체 A',
        weekdays: [1],
        exercises: [
          reps('bench-press', 4, 6, 8, 150),
          reps('row', 4, 6, 8, 150),
          reps('dumbbell-shoulder-press', 3, 8, 12, 90),
          reps('lat-pulldown', 3, 8, 12, 90),
          reps('dumbbell-curl', 3, 10, 12, 60),
          reps('triceps-pushdown', 3, 10, 12, 60),
        ],
      },
      {
        name: '하체 A',
        weekdays: [2],
        exercises: [
          reps('squat', 4, 6, 8, 180),
          reps('romanian-deadlift', 3, 8, 10, 120),
          reps('leg-press', 3, 10, 12, 90),
          reps('leg-curl', 3, 10, 12, 60),
          reps('standing-calf-raise', 4, 12, 15, 60),
        ],
      },
      {
        name: '상체 B',
        weekdays: [4],
        exercises: [
          reps('incline-dumbbell-press', 4, 8, 10, 120),
          reps('pull-up', 4, 6, 10, 120),
          reps('seated-cable-row', 3, 10, 12, 90),
          reps('lateral-raise', 4, 12, 15, 60),
          reps('hammer-curl', 3, 10, 12, 60),
          reps('rope-pushdown', 3, 10, 12, 60),
        ],
      },
      {
        name: '하체 B',
        weekdays: [5],
        exercises: [
          reps('deadlift', 3, 5, 6, 180),
          reps('bulgarian-split-squat', 3, 8, 10, 90),
          reps('leg-extension', 3, 12, 15, 60),
          reps('hip-thrust', 3, 8, 12, 90),
          reps('hanging-knee-raise', 3, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'push-pull-legs',
    name: '밀기·당기기·하체 3분할',
    frequency: '주 3~6회',
    description:
      '미는 운동, 당기는 운동, 하체로 나눠요. 한 바퀴를 돌면 온몸을 다 하게 되고, 시간이 많으면 일주일에 두 바퀴를 돌아요.',
    days: [
      {
        name: '밀기 (가슴·어깨·삼두)',
        weekdays: [1, 4],
        exercises: [
          reps('bench-press', 4, 6, 10, 150),
          reps('incline-dumbbell-press', 3, 8, 12, 90),
          reps('dumbbell-shoulder-press', 3, 8, 12, 90),
          reps('lateral-raise', 4, 12, 15, 60),
          reps('pec-deck', 3, 12, 15, 60),
          reps('rope-pushdown', 3, 10, 15, 60),
        ],
      },
      {
        name: '당기기 (등·이두)',
        weekdays: [2, 5],
        exercises: [
          reps('pull-up', 4, 6, 10, 120),
          reps('row', 4, 8, 10, 120),
          reps('lat-pulldown', 3, 10, 12, 90),
          reps('seated-cable-row', 3, 10, 12, 90),
          reps('face-pull', 3, 12, 15, 60),
          reps('dumbbell-curl', 3, 10, 12, 60),
        ],
      },
      {
        name: '하체·복근',
        weekdays: [3, 6],
        exercises: [
          reps('squat', 4, 6, 10, 180),
          reps('romanian-deadlift', 3, 8, 12, 120),
          reps('leg-press', 3, 10, 15, 90),
          reps('leg-curl', 3, 10, 15, 60),
          reps('standing-calf-raise', 4, 12, 15, 60),
          reps('hanging-leg-raise', 3, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'four-day',
    name: '부위별 4분할',
    frequency: '주 4회',
    description:
      '큰 근육과 작은 근육을 짝지어 하루에 한 부위씩 깊게 해요. 운동을 어느 정도 해 본 사람에게 맞아요.',
    days: [
      {
        name: '가슴·삼두',
        weekdays: [1],
        exercises: [
          reps('bench-press', 4, 6, 10, 150),
          reps('incline-dumbbell-press', 4, 8, 12, 90),
          reps('dips', 3, 8, 12, 90),
          reps('cable-crossover', 3, 12, 15, 60),
          reps('triceps-pushdown', 3, 10, 12, 60),
          reps('overhead-triceps-extension', 3, 10, 12, 60),
        ],
      },
      {
        name: '등·이두',
        weekdays: [2],
        exercises: [
          reps('pull-up', 4, 6, 10, 120),
          reps('row', 4, 8, 10, 120),
          reps('lat-pulldown', 3, 10, 12, 90),
          reps('dumbbell-row', 3, 10, 12, 90),
          reps('curl', 3, 8, 12, 60),
          reps('hammer-curl', 3, 10, 12, 60),
        ],
      },
      {
        name: '하체',
        weekdays: [4],
        exercises: [
          reps('squat', 4, 6, 10, 180),
          reps('leg-press', 4, 10, 12, 120),
          reps('romanian-deadlift', 3, 8, 12, 120),
          reps('leg-extension', 3, 12, 15, 60),
          reps('leg-curl', 3, 12, 15, 60),
          reps('standing-calf-raise', 4, 12, 15, 60),
        ],
      },
      {
        name: '어깨·복근',
        weekdays: [5],
        exercises: [
          reps('shoulder-press', 4, 6, 10, 120),
          reps('lateral-raise', 4, 12, 15, 60),
          reps('reverse-pec-deck', 4, 12, 15, 60),
          reps('front-raise', 3, 12, 15, 60),
          reps('dumbbell-shrug', 3, 10, 15, 60),
          reps('cable-crunch', 3, 12, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'five-day',
    name: '부위별 5분할',
    frequency: '주 5회',
    description:
      '가슴·등·하체·어깨·팔을 하루씩 나눠요. 거의 매일 헬스장에 갈 수 있는 사람에게 맞아요.',
    days: [
      {
        name: '가슴',
        weekdays: [1],
        exercises: [
          reps('bench-press', 5, 5, 8, 150),
          reps('incline-bench-press', 4, 8, 10, 120),
          reps('dumbbell-bench-press', 3, 8, 12, 90),
          reps('pec-deck', 3, 12, 15, 60),
          reps('cable-crossover', 3, 12, 15, 60),
        ],
      },
      {
        name: '등',
        weekdays: [2],
        exercises: [
          reps('deadlift', 4, 5, 6, 180),
          reps('pull-up', 4, 6, 10, 120),
          reps('row', 4, 8, 10, 120),
          reps('seated-cable-row', 3, 10, 12, 90),
          reps('straight-arm-pulldown', 3, 12, 15, 60),
        ],
      },
      {
        name: '하체',
        weekdays: [3],
        exercises: [
          reps('squat', 5, 5, 8, 180),
          reps('leg-press', 4, 10, 12, 120),
          reps('leg-extension', 4, 12, 15, 60),
          reps('leg-curl', 4, 10, 15, 60),
          reps('hip-thrust', 3, 8, 12, 90),
          reps('standing-calf-raise', 4, 12, 15, 60),
        ],
      },
      {
        name: '어깨',
        weekdays: [4],
        exercises: [
          reps('shoulder-press', 4, 6, 10, 120),
          reps('dumbbell-shoulder-press', 3, 8, 12, 90),
          reps('lateral-raise', 5, 12, 15, 60),
          reps('bent-over-lateral-raise', 4, 12, 15, 60),
          reps('face-pull', 3, 12, 15, 60),
        ],
      },
      {
        name: '팔·복근',
        weekdays: [5],
        exercises: [
          reps('curl', 4, 8, 12, 75),
          reps('close-grip-bench-press', 4, 8, 10, 90),
          reps('incline-dumbbell-curl', 3, 10, 12, 60),
          reps('skull-crusher', 3, 10, 12, 60),
          reps('hammer-curl', 3, 10, 12, 60),
          reps('hanging-leg-raise', 4, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'home',
    name: '집에서 하는 맨몸 운동',
    frequency: '주 3회',
    description: '기구 없이 온몸을 움직여요. 쉬는 시간을 짧게 잡아 숨이 차게 해요.',
    days: [
      {
        name: '맨몸 전신 A',
        weekdays: [1, 5],
        exercises: [
          reps('bodyweight-squat', 4, 15, 20, 45),
          reps('push-up', 4, 8, 15, 60),
          reps('lunge', 3, 10, 12, 45),
          reps('superman', 3, 12, 15, 45),
          time('plank', 3, 40, 45),
        ],
      },
      {
        name: '맨몸 전신 B',
        weekdays: [3],
        exercises: [
          reps('burpee', 4, 8, 12, 60),
          reps('glute-bridge', 4, 15, 20, 45),
          reps('bench-dips', 3, 10, 15, 60),
          reps('bicycle-crunch', 3, 20, 30, 45),
          reps('mountain-climber', 3, 20, 30, 45),
        ],
      },
    ],
  },
];

/** 고른 루틴 묶음을 내 루틴으로 저장할 모양으로 바꾼다. */
export function routinesFromTemplate(template: GymTemplate, firstSort: number): GymRoutineValues[] {
  return template.days.map((day, index) => ({
    name: day.name,
    folder: template.name,
    weekdays: [...day.weekdays],
    memo: null,
    sort: firstSort + index,
    exercises: day.exercises.flatMap((item): GymExercise[] => {
      const info = builtInExercise(item.key);
      if (!info) return [];
      return [
        {
          exercise: info.key,
          name: info.name,
          ...(info.tracking === 'weight' ? {} : { tracking: info.tracking }),
          rest: item.rest,
          sets: Array.from({ length: item.count }, () => ({ ...item.set })),
        },
      ];
    }),
  }));
}
