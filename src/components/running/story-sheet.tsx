import { Share2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';

import { Chip, ChipRow, Sheet, SwitchRow } from '@/components/gym/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { errorMessage } from '@/lib/format';
import { shareImage } from '@/lib/share-image';

import {
  STORY_HEIGHT,
  STORY_STYLES,
  STORY_WIDTH,
  StoryCard,
  type StoryData,
  type StoryStyle,
} from './story-card';

const PREVIEW_WIDTH = 216;

/** 러닝 카드를 미리 보고 인스타그램 스토리 같은 곳에 올리는 창 */
export function StorySheet({ data, onClose }: { data: StoryData; onClose: () => void }) {
  const card = useRef<Svg>(null);
  const [look, setLook] = useState<StoryStyle>('night');
  const [showRoute, setShowRoute] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);

  async function share() {
    setBusy(true);
    setNotice(null);
    try {
      const png = await new Promise<string>((resolve, reject) => {
        // 그림을 만들지 못하면 답이 오지 않으므로 기다리는 시간을 정해 둔다.
        const timer = setTimeout(() => reject(new Error('그림을 만들지 못했어요.')), 10_000);
        card.current?.toDataURL(
          (base64) => {
            clearTimeout(timer);
            resolve(base64);
          },
          { width: STORY_WIDTH, height: STORY_HEIGHT },
        );
      });
      const result = await shareImage(png.replace(/\s/g, ''), 'meoreoseo-run');
      if (result === 'saved') {
        setNotice({ text: '그림을 내려받았어요. 인스타그램 스토리에서 골라 올리세요.' });
      }
    } catch (error) {
      setNotice({ text: errorMessage(error), bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="스토리 카드"
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          {/* 안내가 스크롤 밑에 가려지지 않도록 단추 바로 위에 둔다. */}
          {notice ? (
            <ThemedText
              type="small"
              themeColor={notice.bad ? 'danger' : 'textSecondary'}
              accessibilityLiveRegion="polite">
              {notice.text}
            </ThemedText>
          ) : null}
          <Button
            label="공유하기"
            loading={busy}
            icon={(color) => <Share2 size={16} color={color} strokeWidth={2.2} />}
            onPress={() => void share()}
          />
        </View>
      }>
      <View
        accessible
        accessibilityLabel="공유할 그림 미리보기"
        style={[styles.preview, look === 'clear' && styles.photo]}>
        <StoryCard
          ref={card}
          data={showRoute ? data : { ...data, route: null }}
          look={look}
          width={PREVIEW_WIDTH}
        />
      </View>
      <ChipRow>
        {STORY_STYLES.map((style) => (
          <Chip
            key={style.value}
            label={style.label}
            selected={look === style.value}
            onPress={() => setLook(style.value)}
          />
        ))}
      </ChipRow>
      {data.route ? (
        <SwitchRow
          label="달린 길 넣기"
          description="지도는 없지만 길 모양이 보여요. 집 근처를 숨기고 싶으면 끄세요."
          value={showRoute}
          onChange={setShowRoute}
        />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {look === 'clear'
          ? '배경이 없는 그림이에요. 내 사진 위에 겹쳐 올릴 때 쓰세요.'
          : '공유 창에서 인스타그램 스토리를 고르면 돼요.'}
      </ThemedText>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: Spacing.two,
  },
  preview: {
    alignSelf: 'center',
    borderRadius: Radius.medium,
    overflow: 'hidden',
  },
  /** 투명한 그림이 보이도록 사진 대신 깔아 두는 색. 공유하는 그림에는 들어가지 않는다 */
  photo: {
    backgroundColor: '#7D8A97',
  },
});
