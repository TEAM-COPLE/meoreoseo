import AsyncStorage from '@react-native-async-storage/async-storage';

import { isDevMode } from './auth';
import { supabase } from './supabase';

/**
 * 대학교 시간표 데이터 모델 · 로컬/클라우드 저장.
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

/**
 * 시간 칸에 숫자 네 자리를 치면 콜론을 넣어 준다. (0930 → 09:30)
 * 글자를 지우는 중에는 그대로 둔다. 안 그러면 콜론을 지울 때마다 다시 생긴다.
 */
export function formatTimeInput(next: string, prev: string): string {
  const isTyping = next.length > prev.length;
  if (!isTyping || !/^\d{4}$/.test(next) || parseTimeToMinutes(next) === null) return next;
  return `${next.slice(0, 2)}:${next.slice(2)}`;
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
    const day = Math.max(0, Math.min(6, Math.round(Number(obj.day ?? 0))));
    const startMin = Math.max(0, Math.min(23 * 60 + 45, Math.round(Number(obj.startMin ?? 540))));
    const endMin = Math.max(startMin + 15, Math.min(24 * 60, Math.round(Number(obj.endMin ?? startMin + 75))));
    out.push({ day, startMin, endMin });
  }
  return out;
}

export async function loadTimetableStore(userId: string | null): Promise<TimetableStore> {
  let local: TimetableStore | null = null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TimetableStore>;
      if (Array.isArray(parsed.semesters) && parsed.semesters.length > 0) {
        local = {
          semesters: parsed.semesters,
          courses: Array.isArray(parsed.courses) ? parsed.courses : [],
        };
      }
    }
  } catch {
    local = null;
  }

  if (userId && !isDevMode()) {
    try {
      const [semRes, courseRes] = await Promise.all([
        supabase
          .from('timetable_semesters')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('timetable_courses')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
      ]);
      if (!semRes.error && semRes.data && semRes.data.length > 0) {
        const semesters: TimetableSemester[] = semRes.data.map((r) => ({
          id: r.id,
          name: r.name,
          isActive: r.is_active,
          startHour: r.start_hour,
          endHour: r.end_hour,
          showWeekend: r.show_weekend,
          updatedAt: r.updated_at,
        }));
        const courses: TimetableCourse[] = (courseRes.data ?? []).map((r) => ({
          id: r.id,
          semesterId: r.semester_id,
          subjectId: r.subject_id,
          name: r.name,
          professor: r.professor,
          room: r.room,
          credits: Number(r.credits) || 3,
          color: r.color,
          slots: normalizeSlots(r.slots),
          memo: r.memo,
          updatedAt: r.updated_at,
        }));
        const remote = { semesters, courses };
        await AsyncStorage.setItem(storageKey(userId), JSON.stringify(remote)).catch(() => {});
        return remote;
      }
    } catch {
      // 오프라인 또는 마이그레이션 전이면 로컬 유지
    }
  }

  if (local) return local;
  const fresh: TimetableStore = {
    semesters: [createDefaultSemester()],
    courses: [],
  };
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(fresh)).catch(() => {});
  return fresh;
}

export async function saveTimetableStore(
  userId: string | null,
  store: TimetableStore,
): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(store)).catch(() => {});
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function upsertSemesterRemote(
  userId: string | null,
  semester: TimetableSemester,
): Promise<void> {
  if (!userId || isDevMode() || !UUID_RE.test(semester.id)) return;
  try {
    await supabase.from('timetable_semesters').upsert({
      id: semester.id,
      user_id: userId,
      name: semester.name,
      is_active: semester.isActive,
      start_hour: semester.startHour,
      end_hour: semester.endHour,
      show_weekend: semester.showWeekend,
      updated_at: semester.updatedAt,
    });
  } catch {
    // ignore
  }
}

export async function upsertCourseRemote(
  userId: string | null,
  course: TimetableCourse,
): Promise<void> {
  if (!userId || isDevMode() || !UUID_RE.test(course.id) || !UUID_RE.test(course.semesterId)) {
    return;
  }
  try {
    await supabase.from('timetable_courses').upsert({
      id: course.id,
      user_id: userId,
      semester_id: course.semesterId,
      subject_id: course.subjectId && UUID_RE.test(course.subjectId) ? course.subjectId : null,
      name: course.name,
      professor: course.professor,
      room: course.room,
      credits: course.credits,
      color: course.color,
      slots: course.slots,
      memo: course.memo,
      updated_at: course.updatedAt,
    });
  } catch {
    // ignore
  }
}

export async function deleteCourseRemote(
  userId: string | null,
  courseId: string,
): Promise<void> {
  if (!userId || isDevMode() || !UUID_RE.test(courseId)) return;
  try {
    await supabase
      .from('timetable_courses')
      .delete()
      .eq('id', courseId)
      .eq('user_id', userId);
  } catch {
    // ignore
  }
}

export async function deleteSemesterRemote(
  userId: string | null,
  semesterId: string,
): Promise<void> {
  if (!userId || isDevMode() || !UUID_RE.test(semesterId)) return;
  try {
    await supabase
      .from('timetable_semesters')
      .delete()
      .eq('id', semesterId)
      .eq('user_id', userId);
  } catch {
    // ignore
  }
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
