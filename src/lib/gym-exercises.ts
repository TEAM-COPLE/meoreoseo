import type { Tables } from './database.types';
import type { Tracking } from './gym';

/**
 * 헬스 종목 사전: 이름, 쓰는 근육, 기구, 무엇을 적는지, 하는 방법.
 *
 * 이름표(key)는 저장된 기록이 가리키므로 한번 정하면 바꾸지 않는다. 이름이나 설명은 고쳐도 된다.
 * 일부 이름표(bench-press, squat, running 등)는 lib/workouts.ts 의 ACTIVITIES 와 같다.
 * 헬스 기능이 생기기 전에 적은 근력 기록이 종목 기록에 이어지고, 유산소는 그 표로 칼로리를 계산한다.
 */

// ───────────────────────── 근육 ─────────────────────────

export type Muscle =
  | 'chest'
  | 'lats'
  | 'upper-back'
  | 'traps'
  | 'lower-back'
  | 'front-delts'
  | 'side-delts'
  | 'rear-delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  | 'cardio'
  | 'full';

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: '가슴',
  lats: '광배',
  'upper-back': '등 가운데',
  traps: '승모',
  'lower-back': '허리',
  'front-delts': '어깨 앞',
  'side-delts': '어깨 옆',
  'rear-delts': '어깨 뒤',
  biceps: '이두',
  triceps: '삼두',
  forearms: '전완',
  abs: '복근',
  obliques: '옆구리',
  quads: '허벅지 앞',
  hamstrings: '허벅지 뒤',
  glutes: '엉덩이',
  adductors: '허벅지 안쪽',
  abductors: '엉덩이 옆',
  calves: '종아리',
  cardio: '유산소',
  full: '전신',
};

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'legs'
  | 'cardio'
  | 'full';

export const MUSCLE_GROUPS: readonly {
  value: MuscleGroup;
  label: string;
  muscles: readonly Muscle[];
}[] = [
  { value: 'chest', label: '가슴', muscles: ['chest'] },
  { value: 'back', label: '등', muscles: ['lats', 'upper-back', 'traps', 'lower-back'] },
  { value: 'shoulders', label: '어깨', muscles: ['front-delts', 'side-delts', 'rear-delts'] },
  { value: 'arms', label: '팔', muscles: ['biceps', 'triceps', 'forearms'] },
  { value: 'core', label: '복근', muscles: ['abs', 'obliques'] },
  {
    value: 'legs',
    label: '하체',
    muscles: ['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'],
  },
  { value: 'cardio', label: '유산소', muscles: ['cardio'] },
  { value: 'full', label: '전신', muscles: ['full'] },
];

const GROUP_OF_MUSCLE = new Map(
  MUSCLE_GROUPS.flatMap((group) => group.muscles.map((muscle) => [muscle, group.value] as const)),
);

export function groupOf(muscle: Muscle): MuscleGroup {
  return GROUP_OF_MUSCLE.get(muscle) ?? 'full';
}

export function groupLabel(group: MuscleGroup): string {
  return MUSCLE_GROUPS.find((item) => item.value === group)?.label ?? '전신';
}

export function isMuscle(value: string | null | undefined): value is Muscle {
  return typeof value === 'string' && value in MUSCLE_LABELS;
}

// ───────────────────────── 기구 ─────────────────────────

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'smith'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'other';

export const EQUIPMENT_OPTIONS: readonly { value: Equipment; label: string }[] = [
  { value: 'barbell', label: '바벨' },
  { value: 'dumbbell', label: '덤벨' },
  { value: 'machine', label: '머신' },
  { value: 'cable', label: '케이블' },
  { value: 'smith', label: '스미스' },
  { value: 'bodyweight', label: '맨몸' },
  { value: 'kettlebell', label: '케틀벨' },
  { value: 'band', label: '밴드' },
  { value: 'other', label: '기타' },
];

export function equipmentLabel(equipment: Equipment): string {
  return EQUIPMENT_OPTIONS.find((item) => item.value === equipment)?.label ?? '기타';
}

// ───────────────────────── 종목 ─────────────────────────

export type ExerciseInfo = {
  key: string;
  name: string;
  /** 다른 이름, 줄임말, 영어 이름. 검색할 때 쓴다 */
  aliases: string;
  muscle: Muscle;
  secondary: readonly Muscle[];
  equipment: Equipment;
  tracking: Tracking;
  /** 하는 방법. 직접 만든 종목이면 내가 적은 메모 */
  tip: string;
  /** 직접 만든 종목이면 gym_exercises 의 id */
  customId?: string;
};

function ex(
  key: string,
  name: string,
  aliases: string,
  muscle: Muscle,
  secondary: readonly Muscle[],
  equipment: Equipment,
  tracking: Tracking,
  tip: string,
): ExerciseInfo {
  return { key, name, aliases, muscle, secondary, equipment, tracking, tip };
}

/** 앱에 들어 있는 종목. 같은 부위에서는 많이 하는 것부터 적었다. */
export const EXERCISES: readonly ExerciseInfo[] = [
  // ── 가슴 ──
  ex('bench-press', '벤치프레스', '바벨 벤치 플랫 벤프 Barbell Bench Press', 'chest', ['triceps', 'front-delts'], 'barbell', 'weight',
    '어깨뼈를 모아 벤치에 붙이고, 바를 가슴 가운데로 천천히 내린 뒤 밀어 올려요. 손목은 꺾이지 않게 세우고 엉덩이는 벤치에서 떼지 않아요.'),
  ex('incline-bench-press', '인클라인 벤치프레스', '윗가슴 인벤 Incline Barbell Bench Press', 'chest', ['front-delts', 'triceps'], 'barbell', 'weight',
    '벤치를 30도쯤 세우고 바를 쇄골 아래 윗가슴으로 내려요. 각도가 너무 높으면 어깨에 힘이 몰려요.'),
  ex('dumbbell-bench-press', '덤벨 벤치프레스', '덤벤 플랫 덤벨프레스 Dumbbell Bench Press', 'chest', ['triceps', 'front-delts'], 'dumbbell', 'weight',
    '덤벨을 가슴 옆까지 깊게 내리고 가슴을 모으며 밀어 올려요. 팔꿈치는 몸통과 45~60도로 벌려요. 무게는 덤벨 한 개 기준으로 적어요.'),
  ex('incline-dumbbell-press', '인클라인 덤벨프레스', '윗가슴 인덤프 Incline Dumbbell Press', 'chest', ['front-delts', 'triceps'], 'dumbbell', 'weight',
    '벤치를 30도쯤 세우고 덤벨을 윗가슴 옆으로 내린 뒤 위로 모아 올려요. 어깨가 앞으로 말리지 않게 가슴을 펴요.'),
  ex('decline-bench-press', '디클라인 벤치프레스', '아랫가슴 Decline Bench Press', 'chest', ['triceps'], 'barbell', 'weight',
    '머리가 아래로 가는 벤치에 다리를 고정하고 바를 아랫가슴으로 내려요. 혼자 할 때는 가벼운 무게로 해요.'),
  ex('decline-dumbbell-press', '디클라인 덤벨프레스', '아랫가슴 Decline Dumbbell Press', 'chest', ['triceps'], 'dumbbell', 'weight',
    '덤벨을 아랫가슴 옆으로 내린 뒤 모으며 밀어 올려요. 내릴 때 천천히 버텨요.'),
  ex('chest-press-machine', '체스트프레스 머신', '해머 스트렝스 가슴 프레스 Machine Chest Press', 'chest', ['triceps', 'front-delts'], 'machine', 'weight',
    '손잡이가 가슴 가운데 높이에 오게 의자를 맞춰요. 등을 붙이고 팔꿈치가 다 펴지기 직전까지 밀어요.'),
  ex('incline-chest-press-machine', '인클라인 체스트프레스 머신', '윗가슴 머신 해머 인클라인 Incline Machine Press', 'chest', ['front-delts', 'triceps'], 'machine', 'weight',
    '손잡이가 윗가슴 높이에 오게 앉아요. 어깨를 으쓱하지 말고 가슴으로 밀어 올려요.'),
  ex('smith-bench-press', '스미스 벤치프레스', '스미스머신 벤치 Smith Machine Bench Press', 'chest', ['triceps', 'front-delts'], 'smith', 'weight',
    '바가 가슴 가운데로 떨어지게 벤치 위치를 먼저 맞춰요. 안전 고리 높이를 꼭 확인해요.'),
  ex('smith-incline-press', '스미스 인클라인 프레스', '윗가슴 스미스머신 Smith Incline Press', 'chest', ['front-delts', 'triceps'], 'smith', 'weight',
    '벤치를 30도쯤 세우고 바가 쇄골 아래로 내려오게 맞춰요. 천천히 내리고 빠르게 밀어요.'),
  ex('pec-deck', '펙덱 플라이', '버터플라이 머신 플라이 Pec Deck Machine Fly', 'chest', ['front-delts'], 'machine', 'weight',
    '팔꿈치를 살짝 굽힌 채 큰 나무를 껴안듯 모아요. 다 모았을 때 1초 멈춰 가슴을 조여요.'),
  ex('cable-crossover', '케이블 크로스오버', '케이블 플라이 Cable Crossover Fly', 'chest', ['front-delts'], 'cable', 'weight',
    '한 발 앞으로 나와 가슴을 펴고, 팔꿈치 각도를 그대로 둔 채 두 손을 앞에서 모아요. 무게는 한쪽 기준으로 적어요.'),
  ex('low-cable-fly', '로우 케이블 플라이', '윗가슴 로우 투 하이 Low to High Cable Fly', 'chest', ['front-delts'], 'cable', 'weight',
    '도르래를 맨 아래에 두고 손을 아래에서 얼굴 앞 높이로 모아 올려요. 윗가슴에 힘이 들어가야 해요.'),
  ex('dumbbell-fly', '덤벨 플라이', 'Dumbbell Fly', 'chest', ['front-delts'], 'dumbbell', 'weight',
    '팔꿈치를 살짝 굽힌 채 팔을 양옆으로 벌렸다가 모아요. 어깨보다 너무 아래로 내리지 않아요.'),
  ex('incline-dumbbell-fly', '인클라인 덤벨 플라이', '윗가슴 Incline Dumbbell Fly', 'chest', ['front-delts'], 'dumbbell', 'weight',
    '벤치를 30도쯤 세우고 덤벨을 벌렸다가 윗가슴 위로 모아요. 가벼운 무게로 늘어나는 느낌에 집중해요.'),
  ex('dips', '딥스', '평행봉 Chest Dip', 'chest', ['triceps', 'front-delts'], 'bodyweight', 'bodyweight',
    '상체를 앞으로 조금 숙이면 가슴, 세우면 삼두에 힘이 더 가요. 어깨가 아프지 않은 깊이까지만 내려가요.'),
  ex('assisted-dips', '어시스트 딥스', '딥스 머신 보조 Assisted Dip Machine', 'chest', ['triceps', 'front-delts'], 'machine', 'assisted',
    '보조 무게가 클수록 쉬워요. 무릎을 받침에 올리고 천천히 내려갔다가 밀어 올라와요.'),
  ex('push-up', '팔굽혀펴기', '푸시업 푸쉬업 Push Up', 'chest', ['triceps', 'front-delts', 'abs'], 'bodyweight', 'bodyweight',
    '머리부터 발끝까지 일직선을 유지하고 가슴이 바닥에 닿기 직전까지 내려가요. 허리가 처지지 않게 배에 힘을 줘요.'),
  ex('incline-push-up', '인클라인 푸시업', '벤치 팔굽혀펴기 쉬운 푸시업 Incline Push Up', 'chest', ['triceps', 'front-delts'], 'bodyweight', 'reps',
    '벤치나 바에 손을 짚고 해요. 손 위치가 높을수록 쉬워서 처음 시작할 때 좋아요.'),
  ex('dumbbell-pullover', '덤벨 풀오버', 'Dumbbell Pullover', 'chest', ['lats', 'triceps'], 'dumbbell', 'weight',
    '벤치에 등을 대고 덤벨을 머리 뒤로 천천히 넘겼다가 가슴 위로 가져와요. 허리가 뜨지 않게 해요.'),

  // ── 등 ──
  ex('lat-pulldown', '랫풀다운', '랫풀 와이드 그립 Lat Pulldown', 'lats', ['biceps', 'upper-back'], 'cable', 'weight',
    '가슴을 펴고 팔꿈치를 옆구리로 당긴다는 느낌으로 바를 쇄골까지 내려요. 상체를 뒤로 크게 젖히지 않아요.'),
  ex('close-grip-pulldown', '클로즈그립 랫풀다운', 'V바 맥그립 Close Grip Pulldown', 'lats', ['biceps', 'upper-back'], 'cable', 'weight',
    '좁은 손잡이를 잡고 가슴 쪽으로 당겨요. 올릴 때 광배가 늘어나는 느낌까지 천천히 풀어요.'),
  ex('reverse-grip-pulldown', '언더그립 랫풀다운', '리버스 그립 Reverse Grip Pulldown', 'lats', ['biceps'], 'cable', 'weight',
    '손바닥이 얼굴을 향하게 잡고 팔꿈치를 몸 옆으로 붙여 당겨요. 아래쪽 광배에 힘이 더 들어가요.'),
  ex('one-arm-pulldown', '원암 랫풀다운', '한팔 랫풀 Single Arm Lat Pulldown', 'lats', ['biceps'], 'cable', 'weight',
    '한 팔씩 당겨 좌우 차이를 줄여요. 팔꿈치를 골반 쪽으로 보낸다고 생각해요.'),
  ex('pull-up', '턱걸이', '풀업 Pull Up', 'lats', ['biceps', 'upper-back', 'forearms'], 'bodyweight', 'bodyweight',
    '어깨를 먼저 끌어내린 뒤 가슴을 바 쪽으로 당겨 올라가요. 내려올 때도 힘을 빼지 말고 천천히 내려와요.'),
  ex('chin-up', '친업', '언더그립 턱걸이 Chin Up', 'lats', ['biceps', 'upper-back'], 'bodyweight', 'bodyweight',
    '손바닥이 얼굴을 향하게 어깨너비로 잡아요. 턱걸이보다 이두에 힘이 더 들어가서 조금 쉬워요.'),
  ex('assisted-pull-up', '어시스트 풀업', '턱걸이 머신 보조 풀업 Assisted Pull Up Machine', 'lats', ['biceps', 'upper-back'], 'machine', 'assisted',
    '보조 무게가 클수록 쉬워요. 보조를 조금씩 줄여 가며 맨몸 턱걸이를 목표로 해요.'),
  ex('row', '바벨 로우', '벤트오버 로우 바로우 Bent Over Barbell Row', 'upper-back', ['lats', 'biceps', 'lower-back'], 'barbell', 'weight',
    '엉덩이를 뒤로 빼고 상체를 숙인 채 바를 배꼽 쪽으로 당겨요. 허리는 곧게 펴고 반동을 쓰지 않아요.'),
  ex('pendlay-row', '펜들레이 로우', 'Pendlay Row', 'upper-back', ['lats', 'biceps', 'lower-back'], 'barbell', 'weight',
    '상체를 바닥과 나란히 두고, 한 번 할 때마다 바를 바닥에 내려놓았다가 빠르게 당겨요.'),
  ex('t-bar-row', '티바 로우', 'T바 로우 T Bar Row', 'upper-back', ['lats', 'biceps', 'lower-back'], 'barbell', 'weight',
    '가슴을 펴고 손잡이를 명치 쪽으로 당겨 어깨뼈를 모아요. 허리가 굽지 않게 해요. 원판 무게만 적어도 돼요.'),
  ex('dumbbell-row', '원암 덤벨 로우', '한팔 덤벨 로우 One Arm Dumbbell Row', 'lats', ['upper-back', 'biceps'], 'dumbbell', 'weight',
    '한 손과 무릎을 벤치에 대고 덤벨을 골반 쪽으로 끌어올려요. 몸통이 돌아가지 않게 해요.'),
  ex('chest-supported-row', '체스트 서포티드 로우', '인클라인 덤벨 로우 엎드려 로우 Chest Supported Row', 'upper-back', ['lats', 'rear-delts', 'biceps'], 'dumbbell', 'weight',
    '벤치에 가슴을 대고 엎드려 당겨요. 허리에 부담이 적어서 등에만 집중하기 좋아요.'),
  ex('seated-cable-row', '시티드 케이블 로우', '롱풀 케이블 로우 Seated Cable Row', 'upper-back', ['lats', 'biceps'], 'cable', 'weight',
    '가슴을 펴고 손잡이를 배 쪽으로 당겨 어깨뼈를 모아요. 상체를 앞뒤로 흔들지 않아요.'),
  ex('row-machine', '시티드 로우 머신', '로우 머신 해머 로우 Machine Row', 'upper-back', ['lats', 'biceps'], 'machine', 'weight',
    '가슴 받침에 몸을 붙이고 팔꿈치를 뒤로 보내며 당겨요. 끝에서 1초 멈춰 등을 조여요.'),
  ex('high-row-machine', '하이 로우 머신', '해머 하이로우 High Row Machine', 'lats', ['upper-back', 'biceps'], 'machine', 'weight',
    '위에서 아래로 비스듬히 당겨요. 팔꿈치를 옆구리 뒤로 보낸다고 생각해요.'),
  ex('straight-arm-pulldown', '암풀다운', '스트레이트 암 풀다운 로프 Straight Arm Pulldown', 'lats', ['triceps', 'abs'], 'cable', 'weight',
    '팔을 거의 편 채로 바를 허벅지까지 눌러 내려요. 팔이 아니라 광배로 누르는 느낌이에요.'),
  ex('inverted-row', '인버티드 로우', '누워 당기기 호주 턱걸이 Inverted Row', 'upper-back', ['lats', 'biceps'], 'bodyweight', 'bodyweight',
    '낮은 바 아래에 누워 몸을 일직선으로 유지하고 가슴을 바로 당겨요. 턱걸이가 어려울 때 좋아요.'),
  ex('deadlift', '데드리프트', '컨벤셔널 데드 Conventional Deadlift', 'lower-back', ['glutes', 'hamstrings', 'traps', 'forearms'], 'barbell', 'weight',
    '바를 정강이에 붙이고 가슴을 펴요. 다리로 바닥을 밀면서 일어나고, 허리가 둥글게 말리면 무게를 줄여요.'),
  ex('rack-pull', '랙풀', '부분 데드리프트 Rack Pull', 'lower-back', ['traps', 'glutes', 'upper-back'], 'barbell', 'weight',
    '바를 무릎 근처 높이에 두고 당겨요. 데드리프트보다 무거운 무게로 등 윗부분을 쓸 수 있어요.'),
  ex('back-extension', '백 익스텐션', '하이퍼 익스텐션 로만체어 Back Extension', 'lower-back', ['glutes', 'hamstrings'], 'bodyweight', 'bodyweight',
    '골반을 받침에 걸고 상체를 숙였다가 일직선까지만 올라와요. 뒤로 과하게 젖히지 않아요.'),
  ex('superman', '슈퍼맨', 'Superman', 'lower-back', ['glutes'], 'bodyweight', 'reps',
    '엎드려서 팔과 다리를 동시에 들어 올리고 1~2초 버텨요. 목은 바닥을 보며 편하게 둬요.'),
  ex('barbell-shrug', '바벨 슈러그', '승모 으쓱 Barbell Shrug', 'traps', ['forearms'], 'barbell', 'weight',
    '팔은 늘어뜨린 채 어깨를 귀 쪽으로 으쓱 올려요. 어깨를 돌리지 않고 위아래로만 움직여요.'),
  ex('dumbbell-shrug', '덤벨 슈러그', '승모 Dumbbell Shrug', 'traps', ['forearms'], 'dumbbell', 'weight',
    '덤벨을 몸 옆에 들고 어깨를 끝까지 올려 1초 멈춰요. 천천히 내려요.'),

  // ── 어깨 ──
  ex('shoulder-press', '오버헤드 프레스', '바벨 숄더프레스 밀리터리 프레스 숄프 OHP Overhead Press', 'front-delts', ['side-delts', 'triceps'], 'barbell', 'weight',
    '배와 엉덩이에 힘을 주고 바를 쇄골에서 머리 위로 밀어 올려요. 허리를 뒤로 꺾지 않아요.'),
  ex('dumbbell-shoulder-press', '덤벨 숄더프레스', '덤숄프 Dumbbell Shoulder Press', 'front-delts', ['side-delts', 'triceps'], 'dumbbell', 'weight',
    '덤벨을 귀 옆 높이까지 내렸다가 위로 밀어 올려요. 팔꿈치를 몸보다 조금 앞에 두면 어깨가 편해요.'),
  ex('shoulder-press-machine', '숄더프레스 머신', '머신 숄프 Machine Shoulder Press', 'front-delts', ['side-delts', 'triceps'], 'machine', 'weight',
    '손잡이가 귀 높이쯤 오게 의자를 맞추고 등을 붙여요. 팔꿈치를 완전히 잠그지 않아요.'),
  ex('smith-shoulder-press', '스미스 숄더프레스', '스미스머신 Smith Shoulder Press', 'front-delts', ['side-delts', 'triceps'], 'smith', 'weight',
    '벤치를 거의 세우고 바가 얼굴 앞을 지나 쇄골까지 오게 맞춰요.'),
  ex('arnold-press', '아놀드 프레스', 'Arnold Press', 'front-delts', ['side-delts', 'triceps'], 'dumbbell', 'weight',
    '손바닥이 얼굴을 보게 시작해 돌리면서 밀어 올려요. 가벼운 무게로 부드럽게 해요.'),
  ex('push-press', '푸시프레스', 'Push Press', 'front-delts', ['triceps', 'quads'], 'barbell', 'weight',
    '무릎을 살짝 굽혔다 펴는 힘을 이용해 바를 밀어 올려요. 내릴 때는 천천히 받아요.'),
  ex('lateral-raise', '사이드 레터럴 레이즈', '사레레 덤벨 옆으로 들기 Dumbbell Lateral Raise', 'side-delts', ['traps'], 'dumbbell', 'weight',
    '팔꿈치를 살짝 굽히고 어깨 높이까지만 옆으로 들어요. 어깨가 으쓱 올라가면 승모에 힘이 가니 무게를 줄여요.'),
  ex('cable-lateral-raise', '케이블 레터럴 레이즈', '케이블 사레레 Cable Lateral Raise', 'side-delts', [], 'cable', 'weight',
    '도르래를 아래에 두고 몸 앞을 지나 옆으로 들어 올려요. 아래에서도 힘이 풀리지 않아 자극이 고르게 와요.'),
  ex('lateral-raise-machine', '레터럴 레이즈 머신', '사레레 머신 Lateral Raise Machine', 'side-delts', [], 'machine', 'weight',
    '팔꿈치로 패드를 밀어 올린다고 생각해요. 어깨 높이에서 잠깐 멈춰요.'),
  ex('front-raise', '프론트 레이즈', '앞으로 들기 Front Raise', 'front-delts', ['side-delts'], 'dumbbell', 'weight',
    '팔을 거의 편 채 눈높이까지 앞으로 들어요. 몸을 뒤로 젖혀 반동을 쓰지 않아요.'),
  ex('bent-over-lateral-raise', '벤트오버 레터럴 레이즈', '벤오레 덤벨 리어 델트 후면 Bent Over Lateral Raise', 'rear-delts', ['upper-back'], 'dumbbell', 'weight',
    '상체를 숙이고 새끼손가락 쪽부터 옆으로 들어 올려요. 등보다 어깨 뒤에 힘이 들어가야 해요.'),
  ex('reverse-pec-deck', '리버스 펙덱 플라이', '리어 델트 머신 후면 Reverse Pec Deck', 'rear-delts', ['upper-back'], 'machine', 'weight',
    '패드를 보고 앉아 팔을 뒤로 벌려요. 어깨뼈를 너무 모으지 않아야 어깨 뒤에 힘이 남아요.'),
  ex('cable-rear-delt-fly', '케이블 리어 델트 플라이', '후면 케이블 Cable Rear Delt Fly', 'rear-delts', ['upper-back'], 'cable', 'weight',
    '케이블을 엇갈리게 잡고 팔을 양옆으로 벌려요. 팔꿈치 각도를 그대로 유지해요.'),
  ex('face-pull', '페이스풀', 'Face Pull', 'rear-delts', ['upper-back', 'traps'], 'cable', 'weight',
    '로프를 눈높이에서 얼굴 쪽으로 당기며 손을 양옆으로 벌려요. 어깨 건강에도 좋은 종목이에요.'),
  ex('upright-row', '업라이트 로우', '바벨 업라이트 Upright Row', 'side-delts', ['traps', 'biceps'], 'barbell', 'weight',
    '팔꿈치가 손보다 높게 가도록 바를 가슴 높이까지 끌어올려요. 어깨가 아프면 넓게 잡거나 하지 않아요.'),
  ex('external-rotation', '익스터널 로테이션', '외회전 회전근개 External Rotation', 'rear-delts', [], 'cable', 'weight',
    '팔꿈치를 옆구리에 붙이고 손을 바깥으로 돌려요. 아주 가벼운 무게로 천천히 해요.'),
  ex('pike-push-up', '파이크 푸시업', 'Pike Push Up', 'front-delts', ['triceps'], 'bodyweight', 'reps',
    '엉덩이를 높이 들어 몸을 ㅅ자로 만들고 머리를 바닥 쪽으로 내려요.'),
  ex('handstand-push-up', '물구나무 푸시업', '핸드스탠드 푸시업 Handstand Push Up', 'front-delts', ['triceps', 'traps'], 'bodyweight', 'reps',
    '벽에 발을 기대고 물구나무를 선 채 머리를 내렸다가 밀어 올려요. 바닥에 매트를 깔아요.'),

  // ── 팔: 이두 ──
  ex('curl', '바벨 컬', '이두 컬 Barbell Curl', 'biceps', ['forearms'], 'barbell', 'weight',
    '팔꿈치를 옆구리에 고정하고 바를 가슴 쪽으로 말아 올려요. 몸을 흔들어 올리지 않아요.'),
  ex('ez-bar-curl', '이지바 컬', 'EZ바 컬 EZ Bar Curl', 'biceps', ['forearms'], 'barbell', 'weight',
    '구부러진 바를 비스듬히 잡아 손목이 편해요. 내릴 때 팔을 끝까지 펴요.'),
  ex('dumbbell-curl', '덤벨 컬', '이두 Dumbbell Curl', 'biceps', ['forearms'], 'dumbbell', 'weight',
    '올리면서 손바닥이 위를 보게 돌려요. 양팔을 번갈아 하면 한 팔 기준 횟수로 적어요.'),
  ex('hammer-curl', '해머 컬', 'Hammer Curl', 'biceps', ['forearms'], 'dumbbell', 'weight',
    '손바닥이 서로 마주 보게 망치 잡듯 잡고 올려요. 팔 바깥쪽과 전완까지 함께 써요.'),
  ex('incline-dumbbell-curl', '인클라인 덤벨 컬', 'Incline Dumbbell Curl', 'biceps', [], 'dumbbell', 'weight',
    '벤치에 기대 팔을 뒤로 늘어뜨린 채 올려요. 이두가 길게 늘어나 가벼운 무게로도 힘들어요.'),
  ex('concentration-curl', '컨센트레이션 컬', 'Concentration Curl', 'biceps', [], 'dumbbell', 'weight',
    '앉아서 팔꿈치를 허벅지 안쪽에 대고 한 팔씩 올려요. 꼭대기에서 1초 멈춰요.'),
  ex('preacher-curl', '프리처 컬', 'Preacher Curl', 'biceps', ['forearms'], 'barbell', 'weight',
    '팔 뒤쪽을 받침에 붙이고 올려요. 맨 아래에서 팔꿈치를 갑자기 펴지 않게 조심해요.'),
  ex('preacher-curl-machine', '암컬 머신', '프리처 컬 머신 이두 머신 Machine Curl', 'biceps', ['forearms'], 'machine', 'weight',
    '팔꿈치가 기계의 회전축과 맞게 의자를 조절해요. 천천히 내려요.'),
  ex('cable-curl', '케이블 컬', 'Cable Curl', 'biceps', ['forearms'], 'cable', 'weight',
    '도르래를 아래에 두고 올려요. 처음부터 끝까지 힘이 일정하게 걸려요.'),

  // ── 팔: 삼두 ──
  ex('triceps-pushdown', '케이블 푸시다운', '프레스다운 푸쉬다운 삼두 Triceps Pushdown', 'triceps', [], 'cable', 'weight',
    '팔꿈치를 옆구리에 고정하고 바를 허벅지까지 눌러 내려요. 어깨가 앞으로 말리지 않게 해요.'),
  ex('rope-pushdown', '로프 푸시다운', '로프 프레스다운 Rope Pushdown', 'triceps', [], 'cable', 'weight',
    '끝에서 로프를 양옆으로 벌리며 팔을 완전히 펴요.'),
  ex('skull-crusher', '라잉 트라이셉스 익스텐션', '스컬 크러셔 삼두 Skull Crusher', 'triceps', [], 'barbell', 'weight',
    '누워서 팔꿈치를 고정하고 바를 이마 위쪽으로 내렸다가 펴요. 팔꿈치가 벌어지지 않게 해요.'),
  ex('overhead-triceps-extension', '덤벨 오버헤드 익스텐션', '삼두 머리 뒤 Overhead Triceps Extension', 'triceps', [], 'dumbbell', 'weight',
    '덤벨을 머리 위에서 뒤로 천천히 내렸다가 펴요. 팔꿈치는 귀 옆에 둬요.'),
  ex('cable-overhead-extension', '케이블 오버헤드 익스텐션', '로프 오버헤드 Cable Overhead Extension', 'triceps', [], 'cable', 'weight',
    '케이블을 등지고 서서 로프를 머리 뒤에서 앞으로 밀어 펴요. 삼두가 길게 늘어나요.'),
  ex('close-grip-bench-press', '클로즈그립 벤치프레스', '좁게 잡는 벤치 Close Grip Bench Press', 'triceps', ['chest', 'front-delts'], 'barbell', 'weight',
    '어깨너비로 잡고 팔꿈치를 몸에 붙여 내려요. 너무 좁게 잡으면 손목이 아파요.'),
  ex('triceps-extension-machine', '트라이셉스 익스텐션 머신', '삼두 머신 딥스 머신 Triceps Machine', 'triceps', [], 'machine', 'weight',
    '팔꿈치 위치를 고정하고 끝까지 눌러 펴요. 올라올 때 천천히 버텨요.'),
  ex('dumbbell-kickback', '덤벨 킥백', '삼두 킥백 Triceps Kickback', 'triceps', [], 'dumbbell', 'weight',
    '상체를 숙이고 위팔을 몸통과 나란히 고정한 채 팔을 뒤로 펴요. 가벼운 무게로 해요.'),
  ex('bench-dips', '벤치 딥스', '의자 딥스 Bench Dips', 'triceps', ['chest', 'front-delts'], 'bodyweight', 'bodyweight',
    '벤치에 손을 짚고 엉덩이를 벤치 가까이로 내렸다가 밀어 올려요. 어깨가 아프면 얕게 해요.'),
  ex('diamond-push-up', '다이아몬드 푸시업', '좁은 팔굽혀펴기 Diamond Push Up', 'triceps', ['chest', 'front-delts'], 'bodyweight', 'reps',
    '두 손의 엄지와 검지로 마름모를 만들어 가슴 아래에 짚고 해요.'),

  // ── 팔: 전완 ──
  ex('wrist-curl', '리스트 컬', '손목 컬 전완 Wrist Curl', 'forearms', [], 'dumbbell', 'weight',
    '팔을 벤치나 허벅지에 대고 손목만 위로 말아 올려요.'),
  ex('reverse-wrist-curl', '리버스 리스트 컬', '손목 펴기 전완 Reverse Wrist Curl', 'forearms', [], 'dumbbell', 'weight',
    '손등이 위로 오게 잡고 손목을 위로 젖혀요. 가벼운 무게로 해요.'),
  ex('reverse-curl', '리버스 컬', '오버그립 컬 Reverse Curl', 'forearms', ['biceps'], 'barbell', 'weight',
    '손등이 위로 오게 바를 잡고 올려요. 손목이 꺾이지 않게 해요.'),
  ex('farmers-walk', '파머스 워크', '파머스 캐리 들고 걷기 Farmer Walk Carry', 'forearms', ['traps', 'abs'], 'dumbbell', 'carry',
    '무거운 덤벨이나 케틀벨을 양손에 들고 곧은 자세로 걸어요. 무게는 한 손 기준으로 적어요.'),
  ex('dead-hang', '데드행', '매달리기 철봉 Dead Hang', 'forearms', ['lats'], 'bodyweight', 'time',
    '철봉에 매달려 버텨요. 악력과 어깨 유연성을 함께 길러요.'),
  ex('hand-gripper', '악력기', '그리퍼 Hand Gripper', 'forearms', [], 'other', 'reps',
    '손잡이가 맞닿을 때까지 쥐었다가 천천히 풀어요. 한 손 기준 횟수로 적어요.'),

  // ── 복근 ──
  ex('crunch', '윗몸일으키기', '싯업 Sit Up', 'abs', ['obliques'], 'bodyweight', 'bodyweight',
    '목을 손으로 당기지 말고 배 힘으로 상체를 말아 올려요. 내려갈 때도 천천히 내려가요.'),
  ex('floor-crunch', '크런치', 'Crunch', 'abs', [], 'bodyweight', 'bodyweight',
    '허리는 바닥에 붙이고 어깨뼈가 뜰 만큼만 올라와요. 배를 짜내듯 숨을 내쉬어요.'),
  ex('cable-crunch', '케이블 크런치', '무릎 꿇고 크런치 Cable Crunch', 'abs', ['obliques'], 'cable', 'weight',
    '무릎을 꿇고 로프를 머리 옆에 고정한 채 배꼽을 보며 몸을 말아요. 팔로 당기지 않아요.'),
  ex('ab-machine', '복근 머신', '크런치 머신 Ab Crunch Machine', 'abs', [], 'machine', 'weight',
    '배를 말아 누르고 올라올 때 천천히 버텨요. 무게보다 끝까지 조이는 데 집중해요.'),
  ex('decline-sit-up', '디클라인 싯업', '경사 윗몸일으키기 Decline Sit Up', 'abs', ['obliques'], 'bodyweight', 'bodyweight',
    '경사 벤치에 다리를 걸고 해요. 쉬워지면 원판을 가슴에 안고 해요.'),
  ex('leg-raise', '레그레이즈', '누워서 다리 들기 Lying Leg Raise', 'abs', ['obliques'], 'bodyweight', 'reps',
    '허리가 뜨지 않게 바닥을 누르며 다리를 올렸다가 바닥에 닿기 직전까지 내려요.'),
  ex('hanging-leg-raise', '행잉 레그레이즈', '매달려 다리 들기 Hanging Leg Raise', 'abs', ['obliques', 'forearms'], 'bodyweight', 'bodyweight',
    '철봉에 매달려 몸을 흔들지 않고 다리를 골반 위까지 올려요.'),
  ex('hanging-knee-raise', '행잉 니레이즈', '매달려 무릎 들기 Hanging Knee Raise', 'abs', ['obliques', 'forearms'], 'bodyweight', 'bodyweight',
    '무릎을 가슴 쪽으로 끌어올려요. 행잉 레그레이즈가 어려울 때 먼저 해요.'),
  ex('toes-to-bar', '토즈 투 바', 'Toes To Bar', 'abs', ['lats', 'forearms'], 'bodyweight', 'reps',
    '철봉에 매달려 발끝이 바에 닿게 올려요.'),
  ex('plank', '플랭크', 'Plank', 'abs', ['obliques', 'lower-back'], 'bodyweight', 'time',
    '팔꿈치를 어깨 아래에 두고 머리부터 발뒤꿈치까지 일직선으로 버텨요. 엉덩이가 처지거나 솟지 않게 해요.'),
  ex('weighted-plank', '중량 플랭크', '원판 플랭크 Weighted Plank', 'abs', ['obliques', 'lower-back'], 'other', 'weight-time',
    '등 위에 원판을 올리고 플랭크를 해요. 옆 사람에게 올려 달라고 해요.'),
  ex('side-plank', '사이드 플랭크', 'Side Plank', 'obliques', ['abs', 'abductors'], 'bodyweight', 'time',
    '옆으로 누워 팔꿈치로 버티며 골반을 들어요. 한쪽 기준 시간으로 적어요.'),
  ex('russian-twist', '러시안 트위스트', 'Russian Twist', 'obliques', ['abs'], 'bodyweight', 'bodyweight',
    '상체를 뒤로 기울이고 몸통을 좌우로 돌려요. 원판이나 덤벨을 들면 더 힘들어요.'),
  ex('bicycle-crunch', '바이시클 크런치', '자전거 크런치 Bicycle Crunch', 'abs', ['obliques'], 'bodyweight', 'reps',
    '팔꿈치와 반대쪽 무릎이 가까워지게 번갈아 비틀어요. 빠르게보다 정확하게 해요.'),
  ex('ab-wheel', '복근 롤러', 'AB 슬라이드 롤아웃 Ab Wheel Rollout', 'abs', ['lats', 'lower-back'], 'other', 'reps',
    '무릎을 대고 바퀴를 앞으로 굴렸다가 배 힘으로 돌아와요. 허리가 꺾이지 않는 곳까지만 가요.'),
  ex('mountain-climber', '마운틴 클라이머', 'Mountain Climber', 'abs', ['obliques', 'quads'], 'bodyweight', 'reps',
    '팔굽혀펴기 자세에서 무릎을 가슴 쪽으로 번갈아 빠르게 당겨요.'),
  ex('v-up', '브이업', 'V Up', 'abs', ['obliques'], 'bodyweight', 'reps',
    '누워서 상체와 다리를 동시에 올려 손이 발에 닿게 해요.'),
  ex('dead-bug', '데드버그', 'Dead Bug', 'abs', ['lower-back'], 'bodyweight', 'reps',
    '누워서 허리를 바닥에 붙인 채 반대쪽 팔과 다리를 번갈아 펴요. 허리가 약한 사람에게 좋아요.'),
  ex('hollow-hold', '할로우 홀드', 'Hollow Hold', 'abs', [], 'bodyweight', 'time',
    '허리를 바닥에 붙이고 팔과 다리를 살짝 띄워 바나나 모양으로 버텨요.'),
  ex('flutter-kick', '플러터 킥', '물장구 Flutter Kick', 'abs', ['quads'], 'bodyweight', 'time',
    '누워서 다리를 살짝 띄우고 물장구치듯 번갈아 움직여요.'),
  ex('side-bend', '덤벨 사이드 벤드', '옆구리 숙이기 Side Bend', 'obliques', [], 'dumbbell', 'weight',
    '한 손에 덤벨을 들고 옆으로 숙였다가 반대쪽 옆구리 힘으로 올라와요.'),
  ex('woodchopper', '케이블 우드초퍼', '도끼질 Cable Woodchopper', 'obliques', ['abs'], 'cable', 'weight',
    '팔은 거의 편 채 몸통을 돌려 대각선으로 당겨요. 팔이 아니라 몸통으로 돌려요.'),

  // ── 하체: 허벅지 앞 ──
  ex('squat', '스쿼트', '바벨 백스쿼트 스쾃 Barbell Back Squat', 'quads', ['glutes', 'hamstrings', 'lower-back'], 'barbell', 'weight',
    '발을 어깨너비로 벌리고 엉덩이를 뒤로 빼며 앉아요. 무릎은 발끝 방향으로, 허리는 곧게 유지해요. 랙의 안전바를 꼭 맞춰요.'),
  ex('front-squat', '프론트 스쿼트', 'Front Squat', 'quads', ['glutes', 'abs'], 'barbell', 'weight',
    '바를 쇄골 앞에 얹고 팔꿈치를 높이 들어요. 상체를 세운 채 앉아 허벅지 앞에 힘이 많이 들어가요.'),
  ex('leg-press', '레그프레스', 'Leg Press', 'quads', ['glutes', 'hamstrings'], 'machine', 'weight',
    '허리와 엉덩이를 받침에 붙이고 무릎이 가슴 쪽으로 올 때까지 내려요. 무릎을 완전히 잠그지 않아요.'),
  ex('hack-squat', '핵스쿼트', '핵 스쿼트 머신 Hack Squat', 'quads', ['glutes'], 'machine', 'weight',
    '등을 받침에 붙이고 깊게 앉았다가 발바닥 전체로 밀어 올려요.'),
  ex('v-squat', '브이 스쿼트', 'V스쿼트 머신 V Squat', 'quads', ['glutes'], 'machine', 'weight',
    '어깨를 패드에 대고 앉아요. 발을 앞쪽에 두면 엉덩이, 가운데 두면 허벅지에 힘이 더 가요.'),
  ex('smith-squat', '스미스 스쿼트', '스미스머신 스쿼트 Smith Squat', 'quads', ['glutes', 'hamstrings'], 'smith', 'weight',
    '발을 바보다 조금 앞에 두고 앉아요. 안전 고리 위치를 먼저 확인해요.'),
  ex('leg-extension', '레그 익스텐션', '레익 Leg Extension', 'quads', [], 'machine', 'weight',
    '무릎이 기계 회전축과 맞게 앉아 다리를 펴요. 끝에서 1초 멈춰 허벅지를 조여요.'),
  ex('goblet-squat', '고블릿 스쿼트', '덤벨 스쿼트 케틀벨 스쿼트 Goblet Squat', 'quads', ['glutes', 'abs'], 'dumbbell', 'weight',
    '덤벨을 가슴 앞에 안고 앉아요. 상체가 저절로 세워져서 스쿼트를 배울 때 좋아요.'),
  ex('bodyweight-squat', '맨몸 스쿼트', '에어 스쿼트 Air Squat', 'quads', ['glutes'], 'bodyweight', 'reps',
    '팔을 앞으로 뻗어 균형을 잡고 허벅지가 바닥과 나란해질 때까지 앉아요.'),
  ex('bulgarian-split-squat', '불가리안 스플릿 스쿼트', '불스스 Bulgarian Split Squat', 'quads', ['glutes', 'hamstrings'], 'dumbbell', 'weight',
    '뒷발을 벤치에 올리고 앞다리로 앉았다 일어나요. 한쪽 다리 기준 횟수로 적어요.'),
  ex('lunge', '런지', '맨몸 런지 Lunge', 'quads', ['glutes', 'hamstrings'], 'bodyweight', 'bodyweight',
    '한 발을 크게 내디뎌 뒷무릎이 바닥에 닿기 직전까지 내려가요. 한쪽 다리 기준 횟수로 적어요.'),
  ex('dumbbell-lunge', '덤벨 런지', 'Dumbbell Lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell', 'weight',
    '덤벨을 양손에 들고 상체를 세운 채 내려가요. 무게는 덤벨 한 개 기준으로 적어요.'),
  ex('walking-lunge', '워킹 런지', '걷는 런지 Walking Lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell', 'weight',
    '앞으로 걸어가면서 런지를 해요. 앞발 뒤꿈치로 밀며 일어나요.'),
  ex('barbell-lunge', '바벨 런지', 'Barbell Lunge', 'quads', ['glutes', 'hamstrings'], 'barbell', 'weight',
    '바를 등에 얹고 해요. 균형을 잃기 쉬우니 가벼운 무게로 시작해요.'),
  ex('step-up', '스텝업', '박스 오르기 Step Up', 'quads', ['glutes', 'hamstrings'], 'dumbbell', 'weight',
    '무릎 높이의 박스에 한 발을 올리고 그 다리 힘만으로 올라서요.'),
  ex('sissy-squat', '시시 스쿼트', 'Sissy Squat', 'quads', [], 'bodyweight', 'bodyweight',
    '무릎을 앞으로 보내며 몸을 뒤로 기울여 앉아요. 무릎이 약하면 하지 않아요.'),
  ex('pistol-squat', '피스톨 스쿼트', '한발 스쿼트 Pistol Squat', 'quads', ['glutes'], 'bodyweight', 'reps',
    '한 다리로 앉았다 일어나요. 처음에는 기둥을 잡고 연습해요.'),
  ex('jump-squat', '점프 스쿼트', 'Jump Squat', 'quads', ['glutes', 'calves'], 'bodyweight', 'reps',
    '앉았다가 힘껏 뛰어올라요. 착지할 때 무릎을 굽혀 충격을 줄여요.'),
  ex('box-jump', '박스 점프', 'Box Jump', 'quads', ['glutes', 'calves'], 'other', 'reps',
    '두 발로 뛰어 박스 위에 부드럽게 착지해요. 내려올 때는 걸어서 내려와요.'),
  ex('wall-sit', '월싯', '벽 스쿼트 투명 의자 Wall Sit', 'quads', ['glutes'], 'bodyweight', 'time',
    '벽에 등을 대고 의자에 앉은 자세로 버텨요.'),

  // ── 하체: 허벅지 뒤와 엉덩이 ──
  ex('romanian-deadlift', '루마니안 데드리프트', '루데 RDL Romanian Deadlift', 'hamstrings', ['glutes', 'lower-back'], 'barbell', 'weight',
    '무릎을 살짝 굽힌 채 엉덩이를 뒤로 밀며 바를 정강이 중간까지 내려요. 허벅지 뒤가 당기면 엉덩이를 앞으로 밀며 올라와요.'),
  ex('dumbbell-romanian-deadlift', '덤벨 루마니안 데드리프트', '덤벨 루데 Dumbbell RDL', 'hamstrings', ['glutes', 'lower-back'], 'dumbbell', 'weight',
    '덤벨을 다리에 붙인 채 엉덩이를 뒤로 밀며 내려요. 허리가 둥글어지지 않게 해요.'),
  ex('stiff-leg-deadlift', '스티프 레그 데드리프트', '스티프 데드 Stiff Leg Deadlift', 'hamstrings', ['glutes', 'lower-back'], 'barbell', 'weight',
    '무릎을 거의 편 채로 내려가 허벅지 뒤를 길게 늘려요. 루마니안보다 가볍게 해요.'),
  ex('single-leg-deadlift', '싱글 레그 데드리프트', '한발 데드 Single Leg Deadlift', 'hamstrings', ['glutes', 'abductors'], 'dumbbell', 'weight',
    '한 발로 서서 반대쪽 다리를 뒤로 뻗으며 숙여요. 골반이 옆으로 돌아가지 않게 해요.'),
  ex('good-morning', '굿모닝', 'Good Morning', 'hamstrings', ['lower-back', 'glutes'], 'barbell', 'weight',
    '바를 등에 얹고 인사하듯 엉덩이를 뒤로 빼며 숙여요. 가벼운 무게로 시작해요.'),
  ex('leg-curl', '라잉 레그컬', '엎드려 레그컬 Lying Leg Curl', 'hamstrings', ['calves'], 'machine', 'weight',
    '엎드려서 발뒤꿈치를 엉덩이 쪽으로 당겨요. 엉덩이가 들리지 않게 눌러요.'),
  ex('seated-leg-curl', '시티드 레그컬', '앉아서 레그컬 Seated Leg Curl', 'hamstrings', ['calves'], 'machine', 'weight',
    '앉아서 패드를 아래로 눌러요. 상체를 조금 숙이면 허벅지 뒤가 더 늘어나요.'),
  ex('nordic-curl', '노르딕 컬', 'Nordic Hamstring Curl', 'hamstrings', ['glutes'], 'bodyweight', 'reps',
    '발목을 고정하고 무릎을 꿇은 채 몸을 앞으로 천천히 내려요. 손으로 바닥을 짚어 받쳐요.'),
  ex('hip-thrust', '힙 쓰러스트', '바벨 힙쓰 Hip Thrust', 'glutes', ['hamstrings', 'quads'], 'barbell', 'weight',
    '등 윗부분을 벤치에 대고 바를 골반에 얹어 엉덩이를 들어 올려요. 꼭대기에서 1초 조여요.'),
  ex('hip-thrust-machine', '힙 쓰러스트 머신', '힙쓰 머신 Hip Thrust Machine', 'glutes', ['hamstrings'], 'machine', 'weight',
    '벨트를 골반에 맞추고 발바닥 전체로 밀어 올려요. 허리를 꺾지 않아요.'),
  ex('glute-bridge', '글루트 브릿지', '힙 브릿지 엉덩이 들기 Glute Bridge', 'glutes', ['hamstrings'], 'bodyweight', 'bodyweight',
    '누워서 무릎을 세우고 엉덩이를 들어 무릎부터 어깨까지 일직선을 만들어요.'),
  ex('sumo-deadlift', '스모 데드리프트', '스모 데드 Sumo Deadlift', 'glutes', ['adductors', 'quads', 'lower-back', 'hamstrings'], 'barbell', 'weight',
    '발을 넓게 벌리고 발끝을 바깥으로 돌려 바를 안쪽에서 잡아요. 상체를 세우고 다리로 밀어요.'),
  ex('trap-bar-deadlift', '트랩바 데드리프트', '헥스바 Trap Bar Deadlift', 'glutes', ['quads', 'hamstrings', 'traps'], 'barbell', 'weight',
    '육각형 바 안에 서서 들어요. 일반 데드리프트보다 허리 부담이 적어요.'),
  ex('kettlebell-swing', '케틀벨 스윙', 'Kettlebell Swing', 'glutes', ['hamstrings', 'lower-back'], 'kettlebell', 'weight',
    '팔로 드는 게 아니라 엉덩이를 튕기는 힘으로 가슴 높이까지 보내요.'),
  ex('cable-pull-through', '케이블 풀스루', 'Cable Pull Through', 'glutes', ['hamstrings'], 'cable', 'weight',
    '케이블을 등지고 다리 사이로 로프를 잡아 엉덩이를 앞으로 밀며 일어나요.'),
  ex('cable-kickback', '케이블 힙 킥백', '엉덩이 킥백 Cable Glute Kickback', 'glutes', ['hamstrings'], 'cable', 'weight',
    '발목에 케이블을 걸고 다리를 뒤로 뻗어요. 허리를 꺾지 말고 엉덩이로만 밀어요.'),
  ex('glute-kickback-machine', '힙 익스텐션 머신', '글루트 머신 엉덩이 킥백 Glute Kickback Machine', 'glutes', ['hamstrings'], 'machine', 'weight',
    '패드를 뒤로 밀며 엉덩이를 조여요. 한쪽 다리 기준 횟수로 적어요.'),
  ex('donkey-kick', '동키킥', 'Donkey Kick', 'glutes', [], 'bodyweight', 'reps',
    '네발로 엎드려 무릎을 굽힌 채 발바닥을 천장으로 밀어 올려요.'),
  ex('hip-abduction', '힙 어브덕션', '아웃타이 이너아우터 벌리기 Hip Abduction', 'abductors', ['glutes'], 'machine', 'weight',
    '무릎을 바깥으로 벌려요. 상체를 조금 숙이면 엉덩이에 힘이 더 들어가요.'),
  ex('hip-adduction', '힙 어덕션', '이너타이 모으기 Hip Adduction', 'adductors', [], 'machine', 'weight',
    '무릎을 안쪽으로 모아요. 벌릴 때 천천히 버텨요.'),
  ex('sumo-squat', '와이드 스쿼트', '스모 스쿼트 덤벨 Sumo Squat', 'adductors', ['glutes', 'quads'], 'dumbbell', 'weight',
    '발을 넓게 벌리고 발끝을 바깥으로 돌려 앉아요. 무릎이 안으로 모이지 않게 해요.'),
  ex('clamshell', '클램쉘', '조개 운동 Clamshell', 'abductors', ['glutes'], 'band', 'reps',
    '옆으로 누워 발을 붙인 채 무릎만 벌려요. 골반이 뒤로 넘어가지 않게 해요.'),
  ex('band-side-step', '밴드 사이드 스텝', '몬스터 워크 Monster Walk', 'abductors', ['glutes'], 'band', 'reps',
    '무릎 위에 밴드를 걸고 살짝 앉은 자세로 옆으로 걸어요.'),

  // ── 하체: 종아리 ──
  ex('standing-calf-raise', '스탠딩 카프레이즈', '카프 종아리 머신 Standing Calf Raise', 'calves', [], 'machine', 'weight',
    '발 앞부분으로 서서 뒤꿈치를 아래로 충분히 내렸다가 끝까지 올려요.'),
  ex('seated-calf-raise', '시티드 카프레이즈', '앉아서 종아리 Seated Calf Raise', 'calves', [], 'machine', 'weight',
    '무릎 위에 패드를 대고 뒤꿈치를 올려요. 꼭대기에서 1초 멈춰요.'),
  ex('leg-press-calf-raise', '레그프레스 카프레이즈', '종아리 Leg Press Calf Raise', 'calves', [], 'machine', 'weight',
    '레그프레스 발판 아래쪽에 발 앞부분만 대고 밀어요. 무릎은 살짝 굽혀 둬요.'),
  ex('smith-calf-raise', '스미스 카프레이즈', '종아리 Smith Calf Raise', 'calves', [], 'smith', 'weight',
    '발판 위에 발 앞부분을 올리고 바를 등에 얹어 뒤꿈치를 올려요.'),
  ex('calf-raise', '맨몸 카프레이즈', '까치발 종아리 Bodyweight Calf Raise', 'calves', [], 'bodyweight', 'bodyweight',
    '계단 끝에 서서 뒤꿈치를 내렸다가 올려요. 한 발로 하면 더 힘들어요.'),

  // ── 전신 ──
  ex('clean', '파워 클린', 'Power Clean', 'full', ['glutes', 'traps', 'quads'], 'barbell', 'weight',
    '바닥에서 바를 빠르게 끌어올려 어깨에 받아요. 기술이 필요하니 가볍게 배워요.'),
  ex('clean-and-jerk', '클린 앤 저크', '용상 Clean and Jerk', 'full', ['quads', 'front-delts', 'glutes'], 'barbell', 'weight',
    '클린으로 어깨에 받은 뒤 다리 힘으로 머리 위까지 올려요.'),
  ex('snatch', '스내치', '인상 Snatch', 'full', ['traps', 'glutes', 'quads'], 'barbell', 'weight',
    '넓게 잡고 한 번에 머리 위까지 올려요. 빈 바로 충분히 연습해요.'),
  ex('thruster', '쓰러스터', 'Thruster', 'full', ['quads', 'front-delts', 'triceps'], 'barbell', 'weight',
    '프론트 스쿼트로 앉았다가 일어나는 힘으로 바를 머리 위까지 밀어요.'),
  ex('turkish-get-up', '터키시 겟업', 'Turkish Get Up', 'full', ['abs', 'front-delts', 'glutes'], 'kettlebell', 'weight',
    '케틀벨을 한 손으로 들고 누운 자세에서 일어섰다가 다시 누워요. 눈은 케틀벨을 봐요.'),
  ex('burpee', '버피', '버피 테스트 Burpee', 'full', ['chest', 'quads', 'abs'], 'bodyweight', 'reps',
    '앉아서 손을 짚고 다리를 뒤로 뻗었다가 다시 당겨 일어나며 뛰어요.'),
  ex('jumping-jack', '팔벌려뛰기', '점핑잭 Jumping Jack', 'full', ['calves'], 'bodyweight', 'reps',
    '팔과 다리를 동시에 벌렸다 모으며 뛰어요. 준비 운동으로 좋아요.'),
  ex('wall-ball', '월볼 샷', 'Wall Ball Shot', 'full', ['quads', 'front-delts'], 'other', 'weight',
    '공을 가슴에 안고 앉았다가 일어나며 벽 위로 던지고 받아요.'),
  ex('battle-rope', '배틀로프', 'Battle Rope', 'full', ['front-delts', 'abs'], 'other', 'time',
    '무릎을 살짝 굽히고 줄을 번갈아 빠르게 흔들어요.'),
  ex('sled-push', '슬레드 푸시', '썰매 밀기 Sled Push', 'full', ['quads', 'glutes', 'calves'], 'other', 'carry',
    '몸을 앞으로 기울이고 썰매를 밀며 걸어요. 무게와 민 거리를 적어요.'),
  ex('muscle-up', '머슬업', 'Muscle Up', 'lats', ['chest', 'triceps', 'biceps'], 'bodyweight', 'bodyweight',
    '턱걸이로 빠르게 당겨 올라간 뒤 손목을 넘겨 딥스로 밀어 올라가요.'),

  // ── 유산소 ──
  ex('running', '러닝머신 달리기', '러닝 트레드밀 달리기 조깅 Treadmill Running', 'cardio', ['quads', 'calves'], 'other', 'cardio',
    '앞을 보고 발이 몸 아래에 떨어지게 뛰어요. 처음에는 걷기와 섞어서 해요.'),
  ex('walking', '러닝머신 걷기', '인클라인 워킹 빠르게 걷기 Incline Walking', 'cardio', ['calves', 'glutes'], 'other', 'cardio',
    '경사를 올리면 천천히 걸어도 힘들어요. 손잡이에 기대지 않아요.'),
  ex('indoor-bike', '실내 자전거', '사이클 스피닝 Stationary Bike', 'cardio', ['quads'], 'other', 'cardio',
    '페달이 가장 아래일 때 무릎이 살짝 굽혀지게 안장 높이를 맞춰요.'),
  ex('stair-climber', '천국의 계단', '천계 스텝밀 계단 Stair Climber', 'cardio', ['glutes', 'quads', 'calves'], 'other', 'time',
    '상체를 세우고 발바닥 전체로 밟아요. 손잡이에 몸을 기대지 않아요.'),
  ex('elliptical', '일립티컬', '크로스 트레이너 Elliptical', 'cardio', ['quads', 'glutes'], 'other', 'cardio',
    '무릎에 부담이 적어요. 팔 손잡이도 함께 밀고 당겨요.'),
  ex('rowing', '로잉머신', '조정 로잉 에르고미터 Rowing Machine', 'cardio', ['upper-back', 'quads'], 'other', 'cardio',
    '다리로 밀고, 상체를 젖히고, 팔로 당기는 순서로 해요. 돌아갈 때는 거꾸로예요.'),
  ex('jump-rope', '줄넘기', 'Jump Rope', 'cardio', ['calves'], 'other', 'time',
    '손목으로 줄을 돌리고 낮게 뛰어요. 바닥이 딱딱하면 신발을 꼭 신어요.'),
  ex('assault-bike', '에어 바이크', '어썰트 바이크 Assault Bike', 'cardio', ['quads', 'front-delts'], 'other', 'cardio',
    '세게 밟을수록 힘들어져요. 짧게 전력으로 하고 쉬는 방식에 좋아요.'),
  ex('ski-erg', '스키 에르그', 'Ski Erg', 'cardio', ['lats', 'triceps', 'abs'], 'other', 'cardio',
    '엉덩이를 뒤로 빼며 손잡이를 아래로 당겨요. 팔만 쓰지 않아요.'),
  ex('cycling', '자전거', '야외 라이딩 Cycling', 'cardio', ['quads', 'glutes'], 'other', 'cardio',
    '밖에서 탈 때는 헬멧을 꼭 써요. 거리와 시간을 적어요.'),
  ex('swimming', '수영', 'Swimming', 'cardio', ['lats', 'front-delts'], 'other', 'cardio',
    '거리와 시간을 적어요. 25m 레인 4번이면 0.1km예요.'),
];

const BUILT_IN = new Map(EXERCISES.map((info) => [info.key, info]));

/** 앱에 들어 있는 종목을 이름표로 찾는다. 직접 만든 종목은 나오지 않는다. */
export function builtInExercise(key: string): ExerciseInfo | null {
  return BUILT_IN.get(key) ?? null;
}

// ───────────────────────── 직접 만든 종목 ─────────────────────────

export type CustomExercise = Tables<'gym_exercises'>;

const CUSTOM_PREFIX = 'custom:';

export function customKey(id: string): string {
  return `${CUSTOM_PREFIX}${id}`;
}

/** 서버에 저장된 "직접 만든 종목"을 사전과 같은 모양으로 바꾼다. */
export function toExerciseInfo(row: CustomExercise): ExerciseInfo {
  return {
    key: customKey(row.id),
    name: row.name,
    aliases: '직접 만든 종목',
    muscle: isMuscle(row.muscle) ? row.muscle : 'full',
    secondary: row.secondary.filter(isMuscle),
    equipment: EQUIPMENT_OPTIONS.some((item) => item.value === row.equipment)
      ? (row.equipment as Equipment)
      : 'other',
    tracking: row.tracking,
    tip: row.memo ?? '',
    customId: row.id,
  };
}

export type ExerciseCatalog = {
  /** 직접 만든 종목이 먼저, 그다음 앱에 들어 있는 종목 */
  list: readonly ExerciseInfo[];
  byKey: ReadonlyMap<string, ExerciseInfo>;
};

export function buildCatalog(customs: readonly CustomExercise[]): ExerciseCatalog {
  const list = [...customs.map(toExerciseInfo), ...EXERCISES];
  return { list, byKey: new Map(list.map((info) => [info.key, info])) };
}

// ───────────────────────── 검색 ─────────────────────────

const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

/** 글자의 첫소리만 모은다. 예: "벤치프레스" → "ㅂㅊㅍㄹㅅ" */
function choseongOf(text: string): string {
  let result = '';
  for (const char of text) {
    const code = char.charCodeAt(0) - 0xac00;
    result += code >= 0 && code <= 11171 ? CHOSEONG[Math.floor(code / 588)] : char;
  }
  return result;
}

function simplify(text: string): string {
  return text.toLowerCase().replace(/[\s·\-()]/g, '');
}

/**
 * 종목을 이름·줄임말·영어 이름·첫소리(ㅂㅊㅍㄹㅅ)로 찾는다. 잘 맞는 것이 먼저 온다.
 * 찾는 말이 비어 있으면 목록을 그대로 돌려준다.
 */
export function searchExercises(
  list: readonly ExerciseInfo[],
  query: string,
): readonly ExerciseInfo[] {
  const q = simplify(query);
  if (!q) return list;
  const onlyChoseong = /^[ㄱ-ㅎ]+$/.test(q);
  const scored: { info: ExerciseInfo; score: number }[] = [];
  for (const info of list) {
    const name = simplify(info.name);
    const score = onlyChoseong
      ? choseongOf(name).startsWith(q)
        ? 0
        : choseongOf(name).includes(q)
          ? 1
          : -1
      : name.startsWith(q)
        ? 0
        : name.includes(q)
          ? 1
          : simplify(info.aliases).includes(q)
            ? 2
            : -1;
    if (score >= 0) scored.push({ info, score });
  }
  // 점수가 같으면 원래 순서(많이 하는 것 먼저)를 지킨다.
  return scored.sort((a, b) => a.score - b.score).map((item) => item.info);
}

// ───────────────────────── 종목에 맞는 기본값 ─────────────────────────

/** 바벨처럼 "바 무게"가 있는 기구인지. 원판 계산과 워밍업에 쓴다. */
export function usesBar(info: Pick<ExerciseInfo, 'equipment'> | null | undefined): boolean {
  return info?.equipment === 'barbell' || info?.equipment === 'smith';
}

/** 다음 단계로 올릴 때 더하기 좋은 무게(화면 단위). 하체 바벨은 크게, 덤벨은 작게 올린다. */
export function progressionStep(info: ExerciseInfo | null, unit: 'kg' | 'lb'): number {
  if (info?.equipment === 'dumbbell') return unit === 'lb' ? 5 : 2;
  const heavy =
    info !== null && (groupOf(info.muscle) === 'legs' || info.muscle === 'lower-back');
  if (unit === 'lb') return heavy ? 10 : 5;
  return heavy ? 5 : 2.5;
}
