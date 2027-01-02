import { BatteryWarning } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { CardTitle } from '@/components/gym/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { askToSkipBatterySaving, isBatterySaved } from '@/lib/battery';

/** 배터리 절약 때문에 측정이 끊길 수 있을 때만 보이는 안내. 설정을 바꾸면 사라진다. */
export function BatteryCard() {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void isBatterySaved().then(setSaved);
  }, []);

  if (!saved) return null;
  return (
    <Card>
      <CardTitle title="앱을 닫아도 끊기지 않게" />
      <ThemedText type="small" themeColor="textSecondary">
        휴대폰이 배터리를 아끼려고 멀어서를 끄면 측정이 끊길 수 있어요. 한 번만 허용해 두면 돼요.
      </ThemedText>
      <Button
        label="배터리 절약에서 빼기"
        variant="secondary"
        icon={(color) => <BatteryWarning size={16} color={color} strokeWidth={2.2} />}
        onPress={() =>
          void askToSkipBatterySaving()
            .catch(() => {})
            .then(isBatterySaved)
            .then(setSaved)
        }
      />
    </Card>
  );
}
