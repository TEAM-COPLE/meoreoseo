import { Crown, Medal } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock } from '@/lib/study';

import { LiveBadge } from './common';

/** 그룹·랭킹 목록의 한 줄: 등수, 닉네임, 공부 중 표시, 한 줄 다짐, 공부 시간 */
export const BoardRow = memo(function BoardRow({
  rank,
  nickname,
  statusMessage,
  seconds,
  live,
  liveSubject,
  isMe,
  isOwner = false,
  memberId,
  onKickMember,
  onLongPress,
}: {
  rank: number;
  nickname: string;
  statusMessage: string;
  seconds: number;
  live: boolean;
  liveSubject?: string | null;
  isMe: boolean;
  isOwner?: boolean;
  memberId?: string;
  onKickMember?: (userId: string, nickname: string) => void;
  onLongPress?: () => void;
}) {
  const theme = useTheme();
  const top = rank <= 3;
  const interactive = Boolean(onLongPress || (memberId && onKickMember));
  return (
    <Pressable
      disabled={!interactive}
      onLongPress={
        onLongPress ??
        (memberId && onKickMember ? () => onKickMember(memberId, nickname) : undefined)
      }
      delayLongPress={450}
      accessibilityLabel={`${rank}등 ${nickname}${live ? ' 공부 중' : ''}`}
      style={[
        styles.row,
        {
          backgroundColor: isMe ? theme.tintSoft : theme.backgroundElement,
          borderColor: isMe ? theme.tint : theme.border,
        },
      ]}>
      <View style={styles.rankWrap}>
        {top ? (
          <View style={styles.medalWrap}>
            <Medal
              size={18}
              color={rank === 1 ? theme.accentWarm : rank === 2 ? theme.textSecondary : theme.tint}
              strokeWidth={2}
            />
            <ThemedText type="smallBold" style={styles.medalNum}>
              {rank}
            </ThemedText>
          </View>
        ) : (
          <ThemedText style={styles.rank} themeColor="textSecondary">
            {rank}
          </ThemedText>
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.nameLine}>
          {isOwner ? <Crown size={14} color={theme.accentWarm} strokeWidth={2.1} /> : null}
          <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
            {nickname}
            {isMe ? ' (나)' : ''}
          </ThemedText>
          {live ? <LiveBadge label={liveSubject ? `${liveSubject} 공부 중` : '공부 중'} /> : null}
        </View>
        {statusMessage ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {statusMessage}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText
        style={[styles.time, { color: live ? theme.success : theme.text }]}
        accessibilityLabel={`${Math.floor(seconds / 3600)}시간 ${Math.floor((seconds % 3600) / 60)}분`}>
        {formatClock(seconds)}
      </ThemedText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.large,
    borderWidth: 1,
  },
  rankWrap: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rank: {
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
  },
  medalWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  medalNum: {
    fontSize: 10,
    lineHeight: 12,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  name: {
    flexShrink: 1,
  },
  time: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
