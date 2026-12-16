// The paid home slot, between hot topics and the free board. Server-driven (admin → 배너),
// so swapping or ending an ad needs no OTA. Renders nothing when no banner is live.
import { useEffect, useMemo, useState } from 'react';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { Text } from './StyledText';
import { useTheme } from '../context/ThemeContext';
import { useLang } from '../context/LangContext';
import { getActiveBanner, countBannerView, countBannerClick } from '../lib/api';

export default function HomeAdBanner({ refreshKey = 0 }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const navigation = useNavigation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    let alive = true;
    getActiveBanner()
      .then((res) => {
        if (!alive) return;
        const b = res?.success ? res.data : null;
        setBanner(b || null);
        if (b?.id) countBannerView(b.id);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [refreshKey]);

  if (!banner) return null;

  return (
    <TouchableOpacity
      style={styles.wrap}
      activeOpacity={0.88}
      onPress={() => {
        countBannerClick(banner.id);
        navigation.navigate('PostDetail', { postId: banner.postId });
      }}
      accessibilityRole="button"
      accessibilityLabel={banner.title}
      testID="home-ad-banner"
    >
      <Image source={{ uri: banner.imageUrl }} style={styles.image} contentFit="cover" cachePolicy="memory-disk" transition={150} />
      <View style={styles.badge}><Text style={styles.badgeText}>{t('board.adLabel')}</Text></View>
    </TouchableOpacity>
  );
}

const createStyles = (colors) => StyleSheet.create({
  wrap: {
    marginHorizontal: 16, marginTop: 14, borderRadius: 14, overflow: 'hidden',
    backgroundColor: colors.inputBg, aspectRatio: 12 / 5,
  },
  image: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute', top: 8, right: 8, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0,0,0,0.55)',
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
