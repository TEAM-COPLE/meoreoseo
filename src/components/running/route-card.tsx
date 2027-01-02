import { Maximize2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useChartColor } from '@/components/gym/charts';
import { CardTitle, Sheet } from '@/components/gym/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Radius } from '@/constants/theme';
import { MAP_CREDIT } from '@/lib/route-map';
import type { Route } from '@/lib/run-track';

import { RouteLine } from './route-line';
import { mapSupported, RouteMap } from './route-map';

/**
 * 달린 길을 지도와 함께 보여 주는 카드.
 * 카드 안의 지도는 움직이지 않는다. 화면을 내리려다 지도가 움직이는 일을 막으려는 것이다.
 * 움직이고 확대하려면 "지도 크게 보기"를 누른다. 지도를 못 불러오면 길 모양만 그린다.
 */
export function RouteCard({
  route,
  follow = false,
  note,
}: {
  route: Route;
  /** 달리는 중에 지금 있는 곳을 따라간다 */
  follow?: boolean;
  note?: string;
}) {
  const color = useChartColor();
  const { height } = useWindowDimensions();
  const [failed, setFailed] = useState(!mapSupported);
  const [open, setOpen] = useState(false);
  const fail = () => setFailed(true);

  return (
    <Card>
      <CardTitle title="달린 길" />
      {failed ? (
        <>
          <RouteLine route={route} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            지도를 불러오지 못해서 길 모양만 보여요.
          </ThemedText>
        </>
      ) : (
        <>
          <View accessible accessibilityLabel="달린 길 지도" style={[styles.map, { height: 260 }]}>
            <RouteMap route={route} color={color} follow={follow} onFail={fail} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {MAP_CREDIT}
          </ThemedText>
          <Button
            label="지도 크게 보기"
            size="small"
            variant="secondary"
            icon={(tint) => <Maximize2 size={14} color={tint} strokeWidth={2.2} />}
            onPress={() => setOpen(true)}
          />
        </>
      )}
      {note ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {note}
        </ThemedText>
      ) : null}
      {open && !failed ? (
        <Sheet title="달린 길" maxWidth={960} scroll={false} onClose={() => setOpen(false)}>
          <View style={[styles.map, { height: Math.max(260, height * 0.62) }]}>
            <RouteMap route={route} color={color} interactive onFail={fail} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {MAP_CREDIT}
          </ThemedText>
        </Sheet>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  map: {
    borderRadius: Radius.medium,
    overflow: 'hidden',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
