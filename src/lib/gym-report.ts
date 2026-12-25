import { formatDate } from './dates';
import { exercisesLabel, formatVolume, sessionTotals, sessionUnit, setKindLabel, setLabel, trackingOf } from './gym';
import { formatRecord, RECORD_LABELS, type GymWorkout, type RecordHit } from './gym-history';
import { formatMinutes } from './workouts';

/** 친구에게 보낼 운동 기록 글 */
export function workoutReport(workout: GymWorkout, records: readonly RecordHit[]): string {
  const totals = sessionTotals(workout.exercises);
  const facts = [
    formatDate(workout.date),
    workout.minutes > 0 ? formatMinutes(workout.minutes) : null,
    totals.volume > 0 ? `볼륨 ${formatVolume(totals.volume, sessionUnit(workout.exercises))}` : null,
    `${totals.sets}세트`,
  ].filter(Boolean);

  const blocks = workout.exercises.map((entry) => {
    const tracking = trackingOf(entry);
    const unit = entry.unit ?? 'kg';
    let number = 0;
    const lines = entry.sets.map((set) => {
      const name = set.kind === 'warmup' ? '워밍업' : `${(number += 1)}세트`;
      const kind = set.kind && set.kind !== 'warmup' ? ` (${setKindLabel(set.kind)})` : '';
      return `  ${name}  ${setLabel(set, tracking, unit)}${kind}`;
    });
    return [entry.name, ...lines].join('\n');
  });

  const trophies = records.map(
    (hit) =>
      `🏆 ${hit.name} ${RECORD_LABELS[hit.kind]} ${formatRecord(hit.kind, hit.value, hit.tracking, hit.unit)}`,
  );

  return [
    `💪 ${workout.title || exercisesLabel(workout.exercises)}\n${facts.join(' · ')}`,
    ...blocks,
    ...(trophies.length > 0 ? [trophies.join('\n')] : []),
    '멀어서 앱으로 기록했어요.',
  ].join('\n\n');
}
