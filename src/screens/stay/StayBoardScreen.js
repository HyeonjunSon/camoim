// Roomrent board, shown as listings. Every post on this board comes from the stay form, so the
// board reads straight from /stays: structured cards, filters, a map toggle and "taken" badges.
// Rendered by BoardFeedScreen when the board slug is 'roomrent'.
import { useState, useCallback, useMemo, useLayoutEffect } from 'react';
import { View, FlatList, TouchableOpacity, ScrollView, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '../../components/StyledText';
import CustomHeader from '../../components/CustomHeader';
import EmptyState from '../../components/EmptyState';
import RideOptionSheet from '../../components/RideOptionSheet';
import { useTheme } from '../../context/ThemeContext';
import { useLang } from '../../context/LangContext';
import { useAuth } from '../../context/AuthContext';
import { getStays } from '../../lib/api';
import { formatTime } from '../../lib/time';
import { getTradeLabel } from '../../constants/boards';
import {
  STAY_TYPES, stayTypeOf, stayCondOf, formatPrice, priceUnitKey, formatMoveIn,
  PRICE_STEPS, GENDER_FILTERS, MOVE_IN_FILTERS, filterStays, stayCityKey, stayCityCounts,
} from '../../constants/stays';

// City and type live in their own rows (like the other boards); the rest are sheet filters.
const NO_FILTERS = { city: '', type: '', maxPrice: 0, gender: '', moveIn: '' };
const NO_EXTRA = { maxPrice: 0, gender: '', moveIn: '' };

export default function StayBoardScreen({ navigation, title }) {
  const { colors } = useTheme();
  const { t, lang } = useLang();
  const { user } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const tn = useCallback((key, vars) => Object.entries(vars || {}).reduce(
    (s, [k, v]) => s.replace(`{${k}}`, String(v)), t(key)), [t]);

  // CustomHeader instead of the stack header, like the other board screens
  useLayoutEffect(() => { navigation.setOptions({ headerShown: false }); }, [navigation]);

  const [stays, setStays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sheet, setSheet] = useState(null); // 'type' | 'price' | 'gender' | 'moveIn' | null

  const load = useCallback(async () => {
    try {
      const res = await getStays({ recentClosed: true });
      if (res?.success) { setStays(res.data || []); setFailed(false); }
    } catch { setFailed(true); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  // Refresh on every focus — coming back from the form or a detail where it was marked taken
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = useMemo(() => filterStays(stays, filters), [stays, filters]);
  const openCount = list.filter((s) => s.status === 'active').length;
  const hasFilters = Object.values(filters).some(Boolean);
  const hasExtra = !!(filters.maxPrice || filters.gender || filters.moveIn);
  const totalOpen = useMemo(() => stays.filter((s) => s.status === 'active').length, [stays]);
  // Only cities that have listings, with counts, so Toronto/Vancouver read apart at a glance
  const cityCounts = useMemo(() => {
    const c = stayCityCounts(stays);
    if (filters.city && !c.some((x) => x.city === filters.city)) c.push({ city: filters.city, count: 0 });
    return c;
  }, [stays, filters.city]);
  const cityText = (c) => { const v = t(`city.${c}`); return v && v !== `city.${c}` ? v : c; };

  const sheets = {
    price: {
      title: t('stay.fPrice'),
      options: PRICE_STEPS.map((n) => ({ key: String(n), label: tn('stay.priceUnder', { n: n.toLocaleString('en-CA') }) })),
      label: filters.maxPrice ? tn('stay.priceUnder', { n: filters.maxPrice.toLocaleString('en-CA') }) : t('stay.fPrice'),
    },
    gender: {
      title: t('stay.fGender'),
      options: GENDER_FILTERS.map((x) => ({ key: x.key, label: t(x.labelKey) })),
      label: filters.gender ? t(GENDER_FILTERS.find((x) => x.key === filters.gender).labelKey) : t('stay.fGender'),
    },
    moveIn: {
      title: t('stay.fMoveIn'),
      options: MOVE_IN_FILTERS.map((x) => ({ key: x.key, label: t(x.labelKey) })),
      label: filters.moveIn ? t(MOVE_IN_FILTERS.find((x) => x.key === filters.moveIn).labelKey) : t('stay.fMoveIn'),
    },
  };
  const valueOf = (key) => (key === 'price' ? (filters.maxPrice ? String(filters.maxPrice) : '') : filters[key]);
  const setValue = (key, v) => setFilters((f) => (key === 'price' ? { ...f, maxPrice: Number(v) || 0 } : { ...f, [key]: v }));

  const openMap = () => navigation.navigate('Map', { screen: 'BusinessMap', params: { category: 'stay' } });
  const openCreate = () => navigation.navigate('StayCreate', {});

  // Same shape as PostCard (text left, small thumbnail right) so the board doesn't look foreign
  const renderCard = ({ item: s }) => {
    const type = stayTypeOf(s.stayType);
    const taken = s.status !== 'active';
    const conds = (s.conditions || []).map(stayCondOf).filter(Boolean).slice(0, 2);
    const moveIn = formatMoveIn(s.moveInDate, lang, t);
    const city = stayCityKey(s.city);
    return (
      <TouchableOpacity
        style={[styles.card, taken && styles.cardTaken]}
        activeOpacity={0.75}
        onPress={() => navigation.navigate('StayDetail', { id: s.id })}
        accessibilityRole="button"
      >
        <View style={styles.cardTop}>
          <View style={styles.cardText}>
            <View style={styles.titleRow}>
              <View style={[styles.badge, taken ? styles.badgeTaken : styles.badgeOpen]}>
                <Text style={[styles.badgeText, taken ? styles.badgeTextTaken : styles.badgeTextOpen]}>
                  {getTradeLabel('roomrent', taken ? 'sold' : 'selling', t)}
                </Text>
              </View>
              <Text style={styles.title} numberOfLines={1}>
                <Text style={{ color: type.color, fontWeight: '800' }}>[{t(type.labelKey)}] </Text>
                {s.title}
              </Text>
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              <Text style={[styles.price, taken && styles.priceTaken]}>{formatPrice(s.price)}</Text>
              <Text style={styles.priceUnit}>{t(priceUnitKey(s.priceUnit))}</Text>
              {[s.neighborhood, moveIn && `📅 ${moveIn}`].filter(Boolean).map((x) => `  ·  ${x}`).join('')}
            </Text>
          </View>
          <View style={[styles.thumb, !s.images?.[0] && { backgroundColor: type.soft }]}>
            {s.images?.[0] ? (
              <Image source={{ uri: s.images[0] }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
            ) : (
              <Ionicons name={type.ion} size={22} color={type.color} />
            )}
          </View>
        </View>
        <View style={styles.cardBottom}>
          {!!city && (
            <>
              <Ionicons name="location" size={10} color={colors.primary} />
              <Text style={styles.cityTag}>{cityText(city)}</Text>
              <Text style={styles.dot}>·</Text>
            </>
          )}
          <Text style={styles.small}>{formatTime(s.createdAt)}</Text>
          {conds.map((c) => (
            <Text key={c.key} style={styles.small}>{`  ·  ${t(c.labelKey)}`}</Text>
          ))}
        </View>
      </TouchableOpacity>
    );
  };

  const header = (
    <View>
      {/* City chips — same look as the local boards' city filter, plus counts */}
      <View style={styles.cityRow}>
        <Ionicons name="location" size={14} color={colors.primary} style={{ marginRight: 4 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[{ city: '', count: totalOpen }, ...cityCounts].map((c) => {
            const active = filters.city === c.city;
            return (
              <TouchableOpacity
                key={c.city || 'all'}
                style={[styles.cityChip, active && styles.cityChipActive]}
                onPress={() => setFilters((f) => ({ ...f, city: c.city }))}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                testID={`stay-city-${c.city || 'all'}`}
              >
                <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>
                  {c.city ? cityText(c.city) : t('home.regionAll')} {c.count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Type tabs — the underline tabs other boards use for 말머리 */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
        {[{ key: '', labelKey: 'stay.fAll' }, ...STAY_TYPES].map((x) => {
          const active = filters.type === x.key;
          return (
            <TouchableOpacity
              key={x.key || 'all'}
              style={[styles.typeTab, active && styles.typeTabActive]}
              onPress={() => setFilters((f) => ({ ...f, type: x.key }))}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.typeTabText, active && styles.typeTabTextActive]}>{t(x.labelKey)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Filter row — the sort-chip style of the other boards */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {Object.entries(sheets).map(([key, cfg]) => {
          const active = !!valueOf(key);
          return (
            <TouchableOpacity
              key={key}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setSheet(key)}
              activeOpacity={0.7}
              accessibilityRole="button"
              testID={`stay-filter-${key}`}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{cfg.label}</Text>
              <Ionicons name="chevron-down" size={12} color={active ? '#FFFFFF' : colors.textSecondary} />
            </TouchableOpacity>
          );
        })}
        {hasExtra && (
          <TouchableOpacity style={styles.resetChip} onPress={() => setFilters((f) => ({ ...f, ...NO_EXTRA }))} activeOpacity={0.7}>
            <Ionicons name="refresh" size={13} color={colors.textSecondary} />
            <Text style={styles.resetText}>{t('stay.resetFilters')}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={styles.summary}>
        <Text style={styles.summaryText}>{tn('stay.boardCount', { n: openCount })}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!user && (
            <TouchableOpacity style={styles.linkBtn} onPress={() => navigation.navigate('MyPage', { screen: 'StayMyList' })} activeOpacity={0.7}>
              <Text style={styles.linkText}>{t('stay.boardMine')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.linkBtn, styles.mapBtn]} onPress={openMap} activeOpacity={0.8} testID="stay-board-map">
            <Ionicons name="map" size={14} color={colors.primary} />
            <Text style={[styles.linkText, { color: colors.primary }]}>{t('stay.boardMap')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <CustomHeader navigation={navigation} title={title} />
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(s) => String(s.id)}
          renderItem={renderCard}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: 110 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
          ListEmptyComponent={
            <EmptyState
              compact
              icon="home-outline"
              title={failed ? t('stay.loadFail') : t('stay.boardEmpty')}
              description={failed ? undefined : t('stay.boardEmptySub')}
              ctaLabel={hasFilters ? t('stay.resetFilters') : t('stay.boardRegister')}
              onCtaPress={hasFilters ? () => setFilters(NO_FILTERS) : openCreate}
            />
          }
        />
      )}

      <TouchableOpacity style={styles.fab} onPress={openCreate} activeOpacity={0.85} testID="stay-board-create"
        accessibilityRole="button" accessibilityLabel={t('stay.boardRegister')}>
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      {sheet && (
        <RideOptionSheet
          visible
          title={sheets[sheet].title}
          groups={[{ key: 'all', options: sheets[sheet].options }]}
          value={valueOf(sheet)}
          anyLabel={t('stay.fAll')}
          onSelect={(v) => setValue(sheet, v)}
          onClose={() => setSheet(null)}
        />
      )}
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Header rows — values copied from BoardFeedScreen (cityFilterRow / prefixRow / sortRow)
  cityRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  cityChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.inputBg },
  cityChipActive: { backgroundColor: colors.primary },
  cityChipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  cityChipTextActive: { color: colors.white },
  typeRow: { paddingHorizontal: 16, paddingTop: 10, gap: 16 },
  typeTab: { paddingVertical: 4, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  typeTabActive: { borderBottomColor: colors.primary },
  typeTabText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  typeTabTextActive: { color: colors.text, fontWeight: '800' },
  filterRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6, gap: 6 },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.inputBg,
  },
  filterChipActive: { backgroundColor: colors.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  filterTextActive: { color: colors.white },
  resetChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 6 },
  resetText: { fontSize: 12, color: colors.textSecondary },
  summary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8,
  },
  summaryText: { fontSize: 13, fontWeight: '700', color: colors.text },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  mapBtn: { backgroundColor: colors.primary + '14' },
  linkText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },

  // Card — PostCard's dimensions
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 12, marginHorizontal: 16, marginVertical: 3 },
  cardTaken: { opacity: 0.55 },
  cardTop: { flexDirection: 'row' },
  cardText: { flex: 1, marginRight: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  badgeOpen: { backgroundColor: '#FEE2E2' },
  badgeTaken: { backgroundColor: colors.inputBg },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: -0.2 },
  badgeTextOpen: { color: '#DC2626' },
  badgeTextTaken: { color: colors.textSecondary },
  title: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text, lineHeight: 20 },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  price: { fontSize: 14, fontWeight: '800', color: colors.text },
  priceTaken: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  priceUnit: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  thumb: {
    width: 52, height: 52, borderRadius: 8, overflow: 'hidden',
    backgroundColor: colors.inputBg, alignItems: 'center', justifyContent: 'center',
  },
  cardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cityTag: { fontSize: 10, color: colors.primary, fontWeight: '600', marginLeft: 2 },
  dot: { fontSize: 11, color: colors.textSecondary, marginHorizontal: 3 },
  small: { fontSize: 11, color: colors.textSecondary },

  fab: {
    position: 'absolute', bottom: 24, right: 20,
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 6,
  },
});
