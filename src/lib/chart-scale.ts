/** 그래프의 세로 눈금 계산 */

export type ChartScale = {
  low: number;
  high: number;
  /** 아래에서 위로. low 와 high 를 포함한다 */
  ticks: number[];
};

/** 읽기 쉬운 둥근 수로 눈금을 정한다. 예: 0~83 → 0, 25, 50, 75, 100 */
export function chartScale(min: number, max: number, steps = 3): ChartScale {
  // 값이 모두 같으면 위아래로 조금 벌려서 선이 가운데에 오게 한다.
  const flat = max - min < 1e-9;
  const from = flat ? min - Math.max(1, Math.abs(min) * 0.05) : min;
  const to = flat ? max + Math.max(1, Math.abs(max) * 0.05) : max;
  const rough = (to - from) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough - 1e-9) ?? rough;
  const first = Math.floor(from / step + 1e-9);
  const last = Math.ceil(to / step - 1e-9);
  // 0.1 을 여러 번 더할 때 생기는 0.30000000000000004 같은 꼬리를 없앤다.
  const tidy = (value: number) => Number(value.toPrecision(12));
  const ticks: number[] = [];
  for (let i = first; i <= last; i += 1) ticks.push(tidy(i * step));
  return { low: ticks[0], high: ticks[ticks.length - 1], ticks };
}

/** 값이 low~high 사이의 어디쯤인지 (0~1) */
export function chartRatio({ low, high }: Pick<ChartScale, 'low' | 'high'>, value: number): number {
  return high === low ? 0 : (value - low) / (high - low);
}
