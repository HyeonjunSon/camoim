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
import {
  STAY_TYPES, STAY_ACCENT, stayTypeOf, stayCondOf, formatPrice, priceUnitKey, formatMoveIn,
  PRICE_STEPS, GENDER_FILTERS, MOVE_IN_FILTERS, filterStays,
} from '../../constants/stays';

const NO_FILTERS = { type: '', maxPrice: 0, gender: '', moveIn: '' };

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

  const sheets = {
    type: {
      title: t('stay.fType'),
      options: STAY_TYPES.map((x) => ({ key: x.key, label: t(x.labelKey) })),
      label: filters.type ? t(stayTypeOf(filters.type).labelKey) : t('stay.fType'),
    },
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

  const renderCard = ({ item: s }) => {
    const type = stayTypeOf(s.stayType);
    const taken = s.status !== 'active';
    const conds = (s.conditions || []).map(stayCondOf).filter(Boolean).slice(0, 3);
    const moveIn = formatMoveIn(s.moveInDate, lang, t);
    return (
      <TouchableOpacity
        style={[styles.card, taken && styles.cardTaken]}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('StayDetail', { id: s.id })}
        accessibilityRole="button"
      >
        <View style={styles.thumb}>
          {s.images?.[0] ? (
            <Image source={{ uri: s.images[0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          ) : (
            <View style={[styles.thumbEmpty, { backgroundColor: type.soft }]}>
              <Ionicons name={type.ion} size={30} color={type.color} />
            </View>
          )}
          {taken && (
            <View style={styles.takenOverlay}><Text style={styles.takenText}>{t('stay.filledBadge')}</Text></View>
          )}
        </View>
        <View style={styles.body}>
          <View style={styles.badgeRow}>
            <View style={[styles.typeBadge, { backgroundColor: type.soft }]}>
              <Text style={[styles.typeBadgeText, { color: type.color }]}>{t(type.labelKey)}</Text>
            </View>
            {!!s.city && <Text style={styles.city} numberOfLines={1}>{s.city.charAt(0).toUpperCase() + s.city.slice(1)}</Text>}
            <Text style={styles.ago}>{formatTime(s.createdAt)}</Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.price, taken && styles.priceTaken]}>{formatPrice(s.price)}</Text>
            <Text style={styles.priceUnit}>{t(priceUnitKey(s.priceUnit))}</Text>
          </View>
          <Text style={styles.title} numberOfLines={2}>{s.title}</Text>
          {(!!s.neighborhood || !!moveIn) && (
            <Text style={styles.meta} numberOfLines={1}>
              {[s.neighborhood, moveIn && `📅 ${moveIn}`].filter(Boolean).join(' · ')}
            </Text>
          )}
          {conds.length > 0 && (
            <View style={styles.condRow}>
              {conds.map((c) => (
                <View key={c.key} style={styles.cond}><Text style={styles.condText}>{t(c.labelKey)}</Text></View>
              ))}
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const header = (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {Object.entries(sheets).map(([key, cfg]) => {
          const active = !!valueOf(key);
          return (
            <TouchableOpacity
              key={key}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setSheet(key)}
              activeOpacity={0.8}
              accessibilityRole="button"
              testID={`stay-filter-${key}`}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{cfg.label}</Text>
              <Ionicons name="chevron-down" size={13} color={active ? '#FFFFFF' : colors.textSecondary} />
            </TouchableOpacity>
          );
        })}
        {hasFilters && (
          <TouchableOpacity style={styles.resetChip} onPress={() => setFilters(NO_FILTERS)} activeOpacity={0.8}>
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
            <Ionicons name="map" size={14} color={STAY_ACCENT} />
            <Text style={[styles.linkText, { color: STAY_ACCENT }]}>{t('stay.boardMap')}</Text>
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
  filterRow: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, gap: 8 },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  filterChipActive: { backgroundColor: STAY_ACCENT, borderColor: STAY_ACCENT },
  filterText: { fontSize: 13, fontWeight: '600', color: colors.text },
  filterTextActive: { color: '#FFFFFF' },
  resetChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8 },
  resetText: { fontSize: 13, color: colors.textSecondary },
  summary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10,
  },
  summaryText: { fontSize: 14, fontWeight: '700', color: colors.text },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  mapBtn: { backgroundColor: STAY_ACCENT + '14' },
  linkText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },

  card: {
    flexDirection: 'row', gap: 12,
    backgroundColor: colors.surface, marginHorizontal: 14, marginBottom: 10, padding: 12, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  cardTaken: { opacity: 0.55 },
  thumb: { width: 104, height: 104, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.background },
  thumbEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  takenOverlay: {
    ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  takenText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  typeBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  typeBadgeText: { fontSize: 11, fontWeight: '700' },
  city: { fontSize: 11, color: colors.textSecondary, flexShrink: 1 },
  ago: { fontSize: 11, color: colors.textSecondary, marginLeft: 'auto' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2, marginTop: 2 },
  price: { fontSize: 18, fontWeight: '800', color: STAY_ACCENT },
  priceTaken: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  priceUnit: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  title: { fontSize: 14, fontWeight: '600', color: colors.text, lineHeight: 19 },
  meta: { fontSize: 12, color: colors.textSecondary },
  condRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  cond: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: colors.background },
  condText: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },

  fab: {
    position: 'absolute', right: 20, bottom: 24,
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: STAY_ACCENT, alignItems: 'center', justifyContent: 'center',
    shadowColor: STAY_ACCENT, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 6, elevation: 6,
  },
});
