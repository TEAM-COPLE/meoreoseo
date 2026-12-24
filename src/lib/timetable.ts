import AsyncStorage from '@react-native-async-storage/async-storage';

import { isDevMode } from './auth';
import {
  assertSignedInAs,
  createSyncRunner,
  emptySyncMeta,
  mergeLocalRows,
  mergeRemoteRows,
  needsUpload,
  readSyncMeta,
  removeWithMeta,
  timeOf,
  toSyncError,
  uploadRows,
  withStoreLock,
  writeWithMeta,
  type SyncError,
  type SyncMeta,
} from './device-sync';
import { DEV_USER_ID } from './local-db';
import { supabase } from './supabase';

/**
 * 대학교 시간표 데이터 모델 · 로컬/클라우드 저장.
 *
 * 기기에 먼저 저장하고 서버(timetable_semesters_v2, timetable_courses_v2)와 맞춘다.
 * 합치는 규칙은 device-sync.ts 맨 위에 적혀 있다.
 */

export const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export const TIMETABLE_PALETTE = [
  '#4C6EF5',
  '#F03E3E',
  '#F76707',
  '#37B24D',
  '#0CA678',
  '#7048E8',
  '#AE3EC9',
  '#D6336C',
  '#1C7ED6',
  '#E67700',
] as const;

export type TimetableSlot = {
  /** 0=월, 1=화, 2=수, 3=목, 4=금, 5=토, 6=일 */
  day: number;
  /** 00:00 기준 분 (예: 09:00 = 540, 10:30 = 630) */
  startMin: number;
  endMin: number;
};

export type TimetableCourse = {
  id: string;
  semesterId: string;
  subjectId: string | null;
  name: string;
  professor: string;
  room: string;
  credits: number;
  color: string;
  slots: TimetableSlot[];
  memo: string;
  updatedAt: string;
};

export type TimetableSemester = {
  id: string;
  name: string;
  isActive: boolean;
  startHour: number;
  endHour: number;
  showWeekend: boolean;
  updatedAt: string;
};

export type TimetableStore = {
  semesters: TimetableSemester[];
  courses: TimetableCourse[];
};

export type ImportedTimetableCourse = {
  name: string;
  professor: string;
  room: string;
  credits: number;
  color: string;
  slots: TimetableSlot[];
};

/**
 * 사용자가 ChatGPT · Gemini · Claude 등 본인이 쓰는 AI에
 * 에브리타임 시간표 사진과 함께 붙여넣어 JSON 코드를 받아오는 전용 프롬프트.
 */
export const TIMETABLE_AI_PROMPT = `첨부한 대학교 시간표(에브리타임) 이미지를 분석해서 아래 JSON 형식으로만 변환해 주세요.
설명 문구 없이 JSON 코드 블록만 출력해 주세요.

규칙:
1. day는 반드시 "월", "화", "수", "목", "금", "토", "일" 중 하나를 사용합니다.
2. start와 end는 24시간제 "HH:MM" 형식입니다. (예: 오후 1시 → "13:00", 오후 2시 30분 → "14:30")
3. 같은 과목이 여러 요일에 있으면 하나의 객체로 합치고 slots 배열에 모두 넣습니다.
4. 교수명(professor)이나 강의실(room)이 이미지에 없으면 빈 문자열 ""로 둡니다.
5. credits(학점)는 모르면 3으로 둡니다.
6. color는 반드시 아래 앱 지원 팔레트 10개 중 이미지 블록 색상과 가장 가까운 HEX 코드 하나를 선택합니다:
   - #F03E3E (빨강/코랄)
   - #F76707 (주황)
   - #E67700 (노랑/황토)
   - #37B24D (초록/연두)
   - #0CA678 (민트/청록)
   - #1C7ED6 (하늘/청색)
   - #4C6EF5 (파랑/인디고)
   - #7048E8 (보라)
   - #AE3EC9 (자주/연보라)
   - #D6336C (핑크/로즈)

출력 형식:
\`\`\`json
{
  "courses": [
    {
      "name": "미적분학 I",
      "professor": "홍길동",
      "room": "공학관 302",
      "credits": 3,
      "color": "#4C6EF5",
      "slots": [
        { "day": "월", "start": "09:00", "end": "10:30" },
        { "day": "수", "start": "09:00", "end": "10:30" }
      ]
    }
  ]
}
\`\`\``;

const COLOR_KEYWORD_MAP: Record<string, string> = {
  red: '#F03E3E',
  coral: '#F03E3E',
  salmon: '#F03E3E',
  빨강: '#F03E3E',
  빨간: '#F03E3E',
  붉은: '#F03E3E',
  코랄: '#F03E3E',
  orange: '#F76707',
  주황: '#F76707',
  오렌지: '#F76707',
  yellow: '#E67700',
  amber: '#E67700',
  gold: '#E67700',
  brown: '#E67700',
  노랑: '#E67700',
  노란: '#E67700',
  황토: '#E67700',
  갈색: '#E67700',
  green: '#37B24D',
  lime: '#37B24D',
  olive: '#37B24D',
  초록: '#37B24D',
  연두: '#37B24D',
  녹색: '#37B24D',
  mint: '#0CA678',
  teal: '#0CA678',
  cyan: '#0CA678',
  민트: '#0CA678',
  청록: '#0CA678',
  sky: '#1C7ED6',
  하늘: '#1C7ED6',
  blue: '#4C6EF5',
  indigo: '#4C6EF5',
  navy: '#4C6EF5',
  파랑: '#4C6EF5',
  파란: '#4C6EF5',
  남색: '#4C6EF5',
  purple: '#7048E8',
  violet: '#7048E8',
  보라: '#7048E8',
  자주: '#AE3EC9',
  연보라: '#AE3EC9',
  magenta: '#AE3EC9',
  grape: '#AE3EC9',
  pink: '#D6336C',
  rose: '#D6336C',
  핑크: '#D6336C',
  분홍: '#D6336C',
};

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return null;
}

/**
 * AI가 생성한 임의 HEX(#5E86C7 등)나 색상명, 잘못된 값(#00000 등)을
 * 앱에서 지원하는 TIMETABLE_PALETTE 중 시각적으로 가장 가까운 색으로 변환한다.
 */
export function mapToNearestTimetableColor(
  rawColor: string,
  fallbackIndex: number,
): string {
  const fallback = TIMETABLE_PALETTE[fallbackIndex % TIMETABLE_PALETTE.length];
  const trimmed = rawColor.trim();
  if (!trimmed) return fallback;

  const upper = trimmed.toUpperCase();
  if ((TIMETABLE_PALETTE as readonly string[]).includes(upper)) {
    return upper;
  }

  const lower = trimmed.toLowerCase();
  for (const [keyword, mapped] of Object.entries(COLOR_KEYWORD_MAP)) {
    if (lower.includes(keyword)) return mapped;
  }

  const rgb = parseHexToRgb(trimmed);
  if (!rgb) return fallback;

  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // 완전 검정(#000000)·흰색(#FFFFFF)·무채색 회색 등은 AI가 색을 못 뽑은 경우이므로 기본 팔레트로 배정
  if (max - min < 18) return fallback;

  let bestColor: string = fallback;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const candidate of TIMETABLE_PALETTE) {
    const cRgb = parseHexToRgb(candidate);
    if (!cRgb) continue;
    const [cr, cg, cb] = cRgb;
    const rMean = (r + cr) / 2;
    const dr = r - cr;
    const dg = g - cg;
    const db = b - cb;
    // 사람 눈의 색지각에 가까운 redmean 가중 유클리드 거리
    const dist =
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestColor = candidate;
    }
  }
  return bestColor;
}

const DAY_NAME_MAP: Record<string, number> = {
  월: 0,
  월요일: 0,
  mon: 0,
  monday: 0,
  화: 1,
  화요일: 1,
  tue: 1,
  tuesday: 1,
  수: 2,
  수요일: 2,
  wed: 2,
  wednesday: 2,
  목: 3,
  목요일: 3,
  thu: 3,
  thursday: 3,
  금: 4,
  금요일: 4,
  fri: 4,
  friday: 4,
  토: 5,
  토요일: 5,
  sat: 5,
  saturday: 5,
  일: 6,
  일요일: 6,
  sun: 6,
  sunday: 6,
};

function parseDayValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.round(raw);
    if (rounded >= 0 && rounded <= 6) return rounded;
    return null;
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return null;
  if (str in DAY_NAME_MAP) return DAY_NAME_MAP[str];
  const firstChar = str.slice(0, 1);
  if (firstChar in DAY_NAME_MAP) return DAY_NAME_MAP[firstChar];
  return null;
}

function parseSlotMinutes(rawTime: unknown, rawMin: unknown): number | null {
  if (typeof rawTime === 'string') {
    const parsed = parseTimeToMinutes(rawTime);
    if (parsed !== null) return parsed;
  }
  if (typeof rawMin === 'number' && Number.isFinite(rawMin)) {
    const clamped = Math.max(0, Math.min(24 * 60, Math.round(rawMin)));
    return clamped;
  }
  return null;
}

/**
 * 사용자가 외부 AI로부터 받은 JSON 텍스트(코드블록·앞뒤 설명 포함 가능)를
 * 앱 시간표 과목 배열로 안전하게 파싱한다.
 */
export function parseTimetableImportCode(rawText: string): ImportedTimetableCourse[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('AI가 만들어 준 JSON 코드를 붙여넣어 주세요.');
  }

  // ```json ... ``` 코드블록이 있으면 우선 추출
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = (fenced ? fenced[1] : trimmed).trim();

  // 앞뒤 잡다한 설명 텍스트가 섞여 있으면 첫 { 또는 [ 부터 마지막 } 또는 ] 까지 추출
  const firstBrace = candidate.indexOf('{');
  const firstBracket = candidate.indexOf('[');
  let startIdx = -1;
  let endIdx = -1;
  if (firstBrace >= 0 && (firstBracket === -1 || firstBrace < firstBracket)) {
    startIdx = firstBrace;
    endIdx = candidate.lastIndexOf('}');
  } else if (firstBracket >= 0) {
    startIdx = firstBracket;
    endIdx = candidate.lastIndexOf(']');
  }
  if (startIdx >= 0 && endIdx > startIdx) {
    candidate = candidate.slice(startIdx, endIdx + 1);
  }

  // 흔한 trailing comma 보정
  candidate = candidate.replace(/,\s*([}\]])/g, '$1');

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw new Error('JSON 형식을 읽지 못했어요. AI 응답의 코드 블록 전체를 그대로 복사해 붙여넣어 주세요.');
  }

  const list = Array.isArray((parsed as { courses?: unknown })?.courses)
    ? ((parsed as { courses: unknown[] }).courses)
    : Array.isArray(parsed)
      ? parsed
      : null;

  if (!list || list.length === 0) {
    throw new Error('과목 목록(courses)을 찾지 못했어요. 프롬프트 형식 그대로 생성되었는지 확인해 주세요.');
  }

  const result: ImportedTimetableCourse[] = [];
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const name = String(obj.name ?? obj.title ?? '').trim().slice(0, 60);
    if (!name) return;

    const rawSlots = Array.isArray(obj.slots)
      ? obj.slots
      : Array.isArray(obj.times)
        ? obj.times
        : [];
    const slots: TimetableSlot[] = [];
    for (const s of rawSlots) {
      if (!s || typeof s !== 'object') continue;
      const so = s as Record<string, unknown>;
      const day = parseDayValue(so.day ?? so.weekday);
      if (day === null) continue;
      const startMin = parseSlotMinutes(so.start ?? so.startTime, so.startMin);
      const endMin = parseSlotMinutes(so.end ?? so.endTime, so.endMin);
      if (startMin === null || endMin === null || endMin <= startMin) continue;
      slots.push({ day, startMin, endMin });
    }
    if (slots.length === 0) return;

    const rawColor = String(obj.color ?? '').trim();
    const color = mapToNearestTimetableColor(rawColor, idx);

    const rawCredits = Number(obj.credits);
    const credits =
      Number.isFinite(rawCredits) && rawCredits >= 0 && rawCredits <= 12
        ? Math.round(rawCredits * 10) / 10
        : 3;

    result.push({
      name,
      professor: String(obj.professor ?? '').trim().slice(0, 40),
      room: String(obj.room ?? obj.location ?? '').trim().slice(0, 60),
      credits,
      color,
      slots,
    });
  });

  if (result.length === 0) {
    throw new Error('유효한 과목·시간 데이터를 찾지 못했어요. 요일("월"~"일")과 시간("09:00") 형식을 확인해 주세요.');
  }

  return result;
}

const STORAGE_KEY_PREFIX = 'meoreoseo:university_timetable_v1';

function storageKey(userId: string | null): string {
  return `${STORAGE_KEY_PREFIX}:${userId ?? 'guest'}`;
}

export function createTimetableId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatMinutes(min: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.round(min)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "09:30" 또는 콜론 없는 네 자리 "0930"을 분으로 바꾼다. 없는 시각이면 null. */
export function parseTimeToMinutes(hhmm: string): number | null {
  const text = hhmm.trim();
  const m = text.match(/^(\d{1,2}):(\d{2})$/) ?? text.match(/^(\d{2})(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 24 || min < 0 || min > 59) return null;
  const total = h * 60 + min;
  return total <= 24 * 60 ? total : null;
}

export function totalSemesterCredits(courses: readonly TimetableCourse[]): number {
  return Math.round(courses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0) * 10) / 10;
}

export function defaultSemesterName(): string {
  const now = new Date();
  const year = now.getFullYear();
  const term = now.getMonth() + 1 <= 7 ? '1학기' : '2학기';
  return `${year}년 ${term}`;
}

export function createDefaultSemester(): TimetableSemester {
  return {
    id: createTimetableId(),
    name: defaultSemesterName(),
    isActive: true,
    startHour: 9,
    endHour: 18,
    showWeekend: false,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeSlots(raw: unknown): TimetableSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: TimetableSlot[] = [];
  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    const obj = s as Record<string, unknown>;
    const rawDay = Number(obj.day ?? 0);
    const rawStart = Number(obj.startMin ?? 540);
    const rawEnd = Number(obj.endMin ?? (Number.isFinite(rawStart) ? rawStart + 75 : 615));
    const day = Number.isFinite(rawDay) ? Math.max(0, Math.min(6, Math.round(rawDay))) : 0;
    const startMin = Number.isFinite(rawStart)
      ? Math.max(0, Math.min(23 * 60 + 45, Math.round(rawStart)))
      : 540;
    const endMin = Number.isFinite(rawEnd)
      ? Math.max(startMin + 15, Math.min(24 * 60, Math.round(rawEnd)))
      : Math.min(24 * 60, startMin + 75);
    out.push({ day, startMin, endMin });
  }
  return out;
}

/** 기기에 저장된 시간표를 읽는다. 저장된 것이 없으면 학기·과목이 빈 목록이다. */
async function readDevice(
  userId: string | null,
): Promise<{ store: TimetableStore; meta: SyncMeta }> {
  const key = storageKey(userId);
  const [raw, meta] = await Promise.all([AsyncStorage.getItem(key), readSyncMeta(key)]);
  let parsed: Partial<TimetableStore> = {};
  try {
    parsed = raw ? (JSON.parse(raw) as Partial<TimetableStore>) : {};
  } catch {
    // 저장된 글자가 깨졌으면 읽을 수 있는 것이 없다.
  }
  const store = {
    semesters: Array.isArray(parsed.semesters) ? parsed.semesters : [],
    courses: Array.isArray(parsed.courses) ? parsed.courses : [],
  };
  return { store, meta };
}

/**
 * 선택된 학기가 하나가 아니면 하나만 남긴다. 여러 기기의 시간표를 합치면 둘 이상이 될 수 있다.
 * 과목이 있는 학기를 먼저, 그다음 더 최근에 고친 학기를 고른다.
 */
function keepOneActive(store: TimetableStore): TimetableStore {
  const active = store.semesters.filter((s) => s.isActive);
  if (active.length === 1 || store.semesters.length === 0) return store;
  const hasCourse = new Set(store.courses.map((c) => c.semesterId));
  const [chosen] = [...(active.length > 0 ? active : store.semesters)].sort(
    (a, b) =>
      Number(hasCourse.has(b.id)) - Number(hasCourse.has(a.id)) || timeOf(b) - timeOf(a),
  );
  const nowIso = new Date().toISOString();
  return {
    ...store,
    semesters: store.semesters.map((s) => {
      const nextActive = s.id === chosen.id;
      return s.isActive === nextActive ? s : { ...s, isActive: nextActive, updatedAt: nowIso };
    }),
  };
}

/** 기기에 있던 시간표에 next 를 더한다. deleted 에 적힌 학기·과목은 뺀다. */
function mergeIntoStore(
  stored: TimetableStore,
  next: TimetableStore,
  deleted: ReadonlySet<string>,
): TimetableStore {
  return keepOneActive({
    semesters: mergeLocalRows(stored.semesters, next.semesters, deleted),
    // 학기를 지웠으면 그 학기의 과목도 함께 뺀다.
    courses: mergeLocalRows(stored.courses, next.courses, deleted).filter(
      (c) => !deleted.has(c.semesterId),
    ),
  });
}

/**
 * 시간표를 기기에 저장한다. 지운 학기·과목의 id 는 deletedIds 로 꼭 알려준다.
 * (알려주지 않고 목록에서 빼기만 하면, 화면이 아직 모르는 줄로 보고 지우지 않는다.)
 * 저장하지 못하면 예외를 던진다.
 */
export async function saveTimetableStore(
  userId: string | null,
  store: TimetableStore,
  deletedIds: readonly string[] = [],
): Promise<void> {
  const key = storageKey(userId);
  await withStoreLock(key, async () => {
    const { store: stored, meta } = await readDevice(userId);
    const deleted = new Set([...meta.deleted, ...deletedIds]);
    await writeWithMeta(key, mergeIntoStore(stored, store, deleted), {
      ...meta,
      deleted: [...deleted],
    });
  });
}

// ───────────────────────── 서버와 맞추기 ─────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uploadSemesters(userId: string, semesters: TimetableSemester[]) {
  return uploadRows(semesters, (batch) =>
    supabase.from('timetable_semesters_v2').upsert(
      batch.map((s) => ({
        id: s.id,
        user_id: userId,
        name: s.name,
        is_active: s.isActive,
        start_hour: s.startHour,
        end_hour: s.endHour,
        show_weekend: s.showWeekend,
        updated_at: new Date(timeOf(s)).toISOString(),
      })),
      { onConflict: 'user_id,id' },
    ),
  );
}

function uploadCourses(userId: string, courses: TimetableCourse[]) {
  const upsert = (batch: TimetableCourse[], keepSubject: boolean) =>
    supabase.from('timetable_courses_v2').upsert(
      batch.map((c) => ({
        id: c.id,
        user_id: userId,
        semester_id: c.semesterId,
        subject_id: keepSubject && c.subjectId && UUID_RE.test(c.subjectId) ? c.subjectId : null,
        name: c.name,
        professor: c.professor,
        room: c.room,
        credits: c.credits,
        color: c.color,
        slots: c.slots,
        memo: c.memo,
        updated_at: new Date(timeOf(c)).toISOString(),
      })),
      { onConflict: 'user_id,id' },
    );
  return uploadRows(courses, async (batch) => {
    const result = await upsert(batch, true);
    if (result.error?.code !== '23503') return result;
    // 단건 실패 시에만 해당 행의 subject_id 를 비우고 재시도해, 정상 과목의 연결이 일괄 해제되지 않게 한다.
    if (batch.length === 1 && batch[0].subjectId) {
      return upsert(batch, false);
    }
    return result;
  });
}

async function syncWithServer(userId: string): Promise<void> {
  await assertSignedInAs(userId);
  const [semRes, courseRes] = await Promise.all([
    supabase
      .from('timetable_semesters_v2')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('timetable_courses_v2')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  ]);
  const readError = semRes.error ?? courseRes.error;
  if (readError) throw toSyncError(readError);

  const serverSemesters: TimetableSemester[] = (semRes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    isActive: r.is_active,
    startHour: r.start_hour,
    endHour: r.end_hour,
    showWeekend: r.show_weekend,
    updatedAt: r.updated_at,
  }));
  const serverCourses: TimetableCourse[] = (courseRes.data ?? []).map((r) => ({
    id: r.id,
    semesterId: r.semester_id,
    subjectId: r.subject_id,
    name: r.name,
    professor: r.professor,
    room: r.room,
    credits: Number(r.credits),
    color: r.color,
    slots: normalizeSlots(r.slots),
    memo: r.memo,
    updatedAt: r.updated_at,
  }));

  // 1) 서버에서 받은 내용을 기기 내용과 합쳐 기기에 저장한다.
  const key = storageKey(userId);
  const { store, meta } = await withStoreLock(key, async () => {
    const device = await readDevice(userId);
    // 앱에서는 마지막 학기를 지울 수 없다. 그런데도 서버가 비어 있으면 처음 올리는 것이거나
    // 서버 내용이 없어진 것이므로, 기기 내용을 지우지 않고 전부 다시 올린다.
    const synced = serverSemesters.length > 0 ? { ...device.meta.synced } : {};
    const before: SyncMeta = { synced, deleted: device.meta.deleted };
    const deleted = new Set(before.deleted);

    let semesters = mergeRemoteRows(device.store.semesters, serverSemesters, before);
    const courses = mergeRemoteRows(device.store.courses, serverCourses, before).filter(
      (c) => !deleted.has(c.semesterId),
    );
    // 다른 기기에서 지운 학기라도, 이 기기에서 새로 고친 과목이 남아 있으면 학기를 되살린다.
    const inUse = new Set(courses.map((c) => c.semesterId));
    const revived = device.store.semesters.filter(
      (s) => inUse.has(s.id) && !semesters.some((kept) => kept.id === s.id),
    );
    for (const s of revived) delete synced[s.id];
    semesters = [...semesters, ...revived];

    for (const row of [...serverSemesters, ...serverCourses]) synced[row.id] = timeOf(row);
    const merged = keepOneActive({ semesters, courses });
    // 합친 결과가 비어 있으면(새 사용자) 기본 학기는 loadTimetableStore 쪽에서 만든다.
    await writeWithMeta(key, merged, before);
    return { store: merged, meta: before };
  });

  // 2) 이 기기에서 지운 것을 서버에서도 지운다.
  const onServer = new Set([...serverSemesters, ...serverCourses].map((row) => row.id));
  const toDelete = meta.deleted.filter((id) => onServer.has(id));
  let failed: SyncError | null = null;
  if (toDelete.length > 0) {
    for (const table of ['timetable_courses_v2', 'timetable_semesters_v2'] as const) {
      const { error } = await supabase
        .from(table)
        .delete()
        .eq('user_id', userId)
        .in('id', toDelete);
      if (error) failed ??= toSyncError(error);
    }
  }
  const deletedDone = new Set(failed ? [] : meta.deleted);

  // 3) 서버에 없거나 기기 쪽이 더 최근인 것을 올린다.
  const hasCourse = new Set(store.courses.map((c) => c.semesterId));
  const semesterResult = await uploadSemesters(
    userId,
    store.semesters.filter(
      (s) =>
        needsUpload(s, meta) &&
        // 앱을 처음 열 때 기기마다 자동으로 생기는 빈 학기는, 같은 이름이 서버에 있으면 올리지 않는다.
        (hasCourse.has(s.id) ||
          onServer.has(s.id) ||
          !serverSemesters.some((server) => server.name === s.name)),
    ),
  );
  const semesterIds = new Set(store.semesters.map((s) => s.id));
  const courseResult = await uploadCourses(
    userId,
    // 학기가 없는 과목은 화면에도 나오지 않고 서버도 받지 않는다.
    store.courses.filter((c) => needsUpload(c, meta) && semesterIds.has(c.semesterId)),
  );
  failed ??= semesterResult.error ?? courseResult.error;

  // 4) 성공한 것만 "서버에 있음"으로 적는다. 실패한 것은 다음번에 다시 시도한다.
  await withStoreLock(key, async () => {
    const latest = await readDevice(userId);
    const synced = { ...latest.meta.synced };
    for (const row of [...semesterResult.uploaded, ...courseResult.uploaded]) {
      synced[row.id] = timeOf(row);
    }
    await writeWithMeta(key, latest.store, {
      synced,
      deleted: latest.meta.deleted.filter((id) => !deletedDone.has(id)),
    });
  });

  if (failed) throw failed;
}

const runTimetableSync = createSyncRunner('timetable', syncWithServer);

/**
 * 기기와 서버의 시간표를 맞춘 뒤 결과를 돌려준다.
 * 서버와 맞추지 못해도 기기 내용은 그대로이며, 그 이유를 error 로 알려준다.
 */
export async function syncTimetable(
  userId: string | null,
): Promise<{ store: TimetableStore; error: SyncError | null }> {
  const error = userId && !isDevMode() ? await runTimetableSync(userId) : null;
  const key = storageKey(userId);
  const store = await withStoreLock(key, async () => {
    const device = await readDevice(userId);
    if (device.store.semesters.length > 0) return device.store;
    const fresh = { ...device.store, semesters: [createDefaultSemester()] };
    await writeWithMeta(key, fresh, device.meta);
    return fresh;
  });
  return { store, error };
}

export async function loadTimetableStore(userId: string | null): Promise<TimetableStore> {
  return (await syncTimetable(userId)).store;
}

/**
 * 시간표와 성적이 함께 쓰는 통합 학기 추가 함수.
 * 같은 이름의 학기가 이미 있으면 중복 생성하지 않고 필요 시 활성화만 반영한다.
 */
export async function addTimetableSemester(
  userId: string | null,
  rawName: string,
  options?: { activate?: boolean },
): Promise<{ store: TimetableStore; semester: TimetableSemester; created: boolean }> {
  const name = rawName.trim().slice(0, 40);
  if (!name) {
    throw new Error('학기 이름을 입력해 주세요.');
  }
  const activate = options?.activate ?? false;
  const key = storageKey(userId);
  const now = new Date().toISOString();

  const result = await withStoreLock(key, async () => {
    const { store: stored, meta } = await readDevice(userId);
    const baseSemesters =
      stored.semesters.length > 0 ? stored.semesters : [createDefaultSemester()];
    const existing = baseSemesters.find((s) => s.name.trim() === name);

    if (existing) {
      if (activate && !existing.isActive) {
        const nextSemesters = baseSemesters.map((s) => ({
          ...s,
          isActive: s.id === existing.id,
          updatedAt: now,
        }));
        const nextStore: TimetableStore = {
          ...stored,
          semesters: nextSemesters,
        };
        await writeWithMeta(key, nextStore, meta);
        return {
          store: nextStore,
          semester: { ...existing, isActive: true, updatedAt: now },
          created: false,
        };
      }
      const nextStore: TimetableStore = { ...stored, semesters: baseSemesters };
      if (stored.semesters.length === 0) {
        await writeWithMeta(key, nextStore, meta);
      }
      return { store: nextStore, semester: existing, created: false };
    }

    const shouldActivate = activate || !baseSemesters.some((s) => s.isActive);
    const created: TimetableSemester = {
      id: createTimetableId(),
      name,
      isActive: shouldActivate,
      startHour: 9,
      endHour: 18,
      showWeekend: false,
      updatedAt: now,
    };
    const nextSemesters = shouldActivate
      ? [created, ...baseSemesters.map((s) => ({ ...s, isActive: false, updatedAt: now }))]
      : [...baseSemesters, created];
    const nextStore: TimetableStore = {
      ...stored,
      semesters: nextSemesters,
    };
    await writeWithMeta(key, nextStore, meta);
    return { store: nextStore, semester: created, created: true };
  });

  if (userId && !isDevMode()) {
    void runTimetableSync(userId);
  }
  return result;
}

// ───────────────────────── 오프라인 모드 ↔ 로그인 ─────────────────────────

/** 오프라인 모드에서 만든 시간표가 있는지. 자동으로 생긴 빈 학기 하나뿐이면 없는 것으로 본다. */
export async function hasOfflineTimetable(): Promise<boolean> {
  const { store, meta } = await readDevice(DEV_USER_ID);
  return store.courses.length > 0 || store.semesters.length > 1 || meta.deleted.length > 0;
}

/**
 * 오프라인 모드의 시간표를 로그인한 계정의 기기 저장소로 옮긴다. 옮겼으면 true.
 * 서버에는 다음번에 시간표를 읽을 때 올라간다. 올리지 못해도 기기에 남아 있어 사라지지 않는다.
 */
export async function moveOfflineTimetableTo(userId: string): Promise<boolean> {
  if (!(await hasOfflineTimetable())) return false;
  const offlineKey = storageKey(DEV_USER_ID);
  await withStoreLock(offlineKey, async () => {
    const { store, meta } = await readDevice(DEV_USER_ID);
    await saveTimetableStore(userId, store, meta.deleted);
    await removeWithMeta(offlineKey);
  });
  return true;
}

/** 로그인한 계정의 시간표를 오프라인 모드 저장소로 복사한다. */
export async function copyTimetableToOffline(userId: string): Promise<void> {
  const { store } = await syncTimetable(userId);
  const offlineKey = storageKey(DEV_USER_ID);
  const keepOffline = await hasOfflineTimetable();
  await withStoreLock(offlineKey, async () => {
    const offline = await readDevice(DEV_USER_ID);
    await writeWithMeta(
      offlineKey,
      keepOffline ? mergeIntoStore(offline.store, store, new Set()) : store,
      emptySyncMeta(),
    );
  });
}

/** 해당 계정의 기기 내 시간표 저장소 및 동기화 메타데이터를 삭제한다. */
export async function clearTimetableDeviceData(userId: string | null): Promise<void> {
  if (!userId) return;
  const key = storageKey(userId);
  await withStoreLock(key, async () => {
    await removeWithMeta(key);
  });
}

export function slotsOverlap(a: TimetableSlot, b: TimetableSlot): boolean {
  return a.day === b.day && a.startMin < b.endMin && b.startMin < a.endMin;
}

/**
 * 주어진 시간 슬롯이 기존 과목 목록 중 하나와 겹치면 해당 과목과 겹치는 슬롯을 반환한다.
 */
export function findOverlappingCourse(
  slots: readonly TimetableSlot[],
  existingCourses: readonly TimetableCourse[],
  excludeCourseId?: string,
): { course: TimetableCourse; slot: TimetableSlot } | null {
  for (const existing of existingCourses) {
    if (excludeCourseId && existing.id === excludeCourseId) continue;
    for (const s of slots) {
      for (const es of existing.slots) {
        if (slotsOverlap(s, es)) {
          return { course: existing, slot: es };
        }
      }
    }
  }
  return null;
}
