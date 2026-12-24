/** 웹 사이드바 메뉴 순서. 이 기기(브라우저)에만 저장한다. */
const STORAGE_KEY = 'meoreoseo:web-nav-order-v1';

export function isSameNavOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * 저장된 순서를 지금 있는 메뉴에 맞춘다.
 * - 없어진 메뉴와 중복은 뺀다.
 * - 나중에 새로 생긴 메뉴는 기본 순서의 자리에 끼워 넣는다.
 */
export function normalizeNavOrder<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  const order: T[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (defaults.includes(item) && !order.includes(item)) order.push(item);
    }
  }
  defaults.forEach((item, index) => {
    if (!order.includes(item)) order.splice(Math.min(index, order.length), 0, item);
  });
  return order;
}

/**
 * 화면에 보이는 메뉴들 안에서 item을 targetIndex 자리로 옮긴다.
 * 숨긴 메뉴는 원래 자리에 그대로 둔다. 옮길 게 없으면 받은 배열을 그대로 돌려준다.
 */
export function moveNavItem<T extends string>(
  order: T[],
  visible: readonly T[],
  item: T,
  targetIndex: number,
): T[] {
  const shown = order.filter((entry) => visible.includes(entry));
  const from = shown.indexOf(item);
  const to = Math.max(0, Math.min(shown.length - 1, targetIndex));
  if (from < 0 || from === to) return order;
  shown.splice(from, 1);
  shown.splice(to, 0, item);
  let next = 0;
  return order.map((entry) => (visible.includes(entry) ? shown[next++] : entry));
}

export function readNavOrder<T extends string>(defaults: readonly T[]): T[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeNavOrder(JSON.parse(raw), defaults);
    }
  } catch {
    // 저장된 값을 읽지 못하면 기본 순서를 쓴다.
  }
  return [...defaults];
}

export function saveNavOrder<T extends string>(order: readonly T[], defaults: readonly T[]) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (isSameNavOrder(order, defaults)) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // 저장하지 못해도 이번 화면에서는 바꾼 순서를 쓴다.
  }
}
