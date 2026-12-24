import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui/screen';
import {
  COPYRIGHT_TEXT,
  LEGAL_CONTACT_EMAIL,
  TERMS_EFFECTIVE_DATE,
  TERMS_SECTIONS,
} from '@/constants/legal';
import { Spacing } from '@/constants/theme';

function leave() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

export default function TermsScreen() {
  return (
    <Screen title="서비스 이용약관" onBack={leave} hideSettings>
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          시행일: {TERMS_EFFECTIVE_DATE}
        </ThemedText>
        <ThemedText type="small" selectable style={styles.body}>
          멀어서 앱 및 웹 서비스를 이용하실 때 적용되는 기본 약속과 안내 사항입니다.
        </ThemedText>
      </Card>

      {TERMS_SECTIONS.map((section) => (
        <Card key={section.title}>
          <ThemedText type="smallBold">{section.title}</ThemedText>
          <View style={styles.paragraphs}>
            {section.paragraphs.map((text, idx) => (
              <ThemedText
                key={idx}
                type="small"
                selectable
                themeColor="textSecondary"
                style={styles.body}>
                {text}
              </ThemedText>
            ))}
          </View>
        </Card>
      ))}

      <View style={styles.footer}>
        <View style={styles.footerLinks}>
          <Pressable onPress={() => router.replace('/privacy')}>
            <ThemedText type="small" themeColor="tint" style={styles.link}>
              개인정보처리방침 보기
            </ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary">
            ·
          </ThemedText>
          <Pressable onPress={() => Linking.openURL(`mailto:${LEGAL_CONTACT_EMAIL}`)}>
            <ThemedText type="small" themeColor="tint" style={styles.link}>
              {LEGAL_CONTACT_EMAIL}
            </ThemedText>
          </Pressable>
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.copyright}>
          {COPYRIGHT_TEXT}
        </ThemedText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  paragraphs: {
    gap: Spacing.two,
  },
  body: {
    lineHeight: 21,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  link: {
    textDecorationLine: 'underline',
  },
  copyright: {
    fontSize: 12,
    textAlign: 'center',
  },
});
