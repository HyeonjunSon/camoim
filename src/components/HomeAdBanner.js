// The paid home slot, between hot topics and the free board. Server-driven (admin → 배너),
// so swapping or ending an ad needs no OTA. The server rotates among live banners; one with
// no image renders as a text card. Renders nothing when no banner is live.
import { useEffect, useMemo, useState } from 'react';
import { TouchableOpacity, View, StyleSheet, useWindowDimensions } from 'react-native';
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
  // Explicit size: Yoga's aspectRatio + horizontal margins left the slot narrower than
  // the cards around it (flush left, short on the right). Width = screen minus both margins.
  const { width: screenWidth } = useWindowDimensions();
  const slotWidth = screenWidth - MARGIN * 2;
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
      style={[styles.wrap, { width: slotWidth, height: (slotWidth * 5) / 12 }]}
      activeOpacity={0.88}
      onPress={() => {
        countBannerClick(banner.id);
        navigation.navigate('PostDetail', { postId: banner.postId });
      }}
      accessibilityRole="button"
      accessibilityLabel={banner.title}
      testID="home-ad-banner"
    >
      {banner.imageUrl ? (
        <Image source={{ uri: banner.imageUrl }} style={styles.image} contentFit="cover" cachePolicy="memory-disk" transition={150} />
      ) : (
        // Text banner: most promo posts have no landscape art, so the title is the banner
        <View style={styles.textCard}>
          <Text style={styles.textKicker}>{t('board.adPromo')}</Text>
          <Text style={styles.textTitle} numberOfLines={2}>{banner.title}</Text>
          <Text style={styles.textKicker}>{t('board.adMore')} ›</Text>
        </View>
      )}
      <View style={styles.badge}><Text style={styles.badgeText}>{t('board.adLabel')}</Text></View>
    </TouchableOpacity>
  );
}

const MARGIN = 16;

const createStyles = (colors) => StyleSheet.create({
  wrap: {
    marginHorizontal: MARGIN, marginTop: 14, borderRadius: 14, overflow: 'hidden',
    backgroundColor: colors.inputBg,
  },
  image: { width: '100%', height: '100%' },
  textCard: {
    flex: 1, justifyContent: 'space-between', padding: 16, paddingRight: 44,
    backgroundColor: '#0369A1', // dark sky: white text stays above 4.5:1
  },
  textKicker: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  textTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: '#FFFFFF' },
  badge: {
    position: 'absolute', top: 8, right: 8, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0,0,0,0.55)',
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
