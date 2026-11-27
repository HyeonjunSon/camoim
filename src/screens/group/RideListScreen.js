// Ski carpool board for one group — upcoming trips with route / day / role filters.
// Reached from GroupDetailScreen when the group has features: ['rideshare'].
import { useState, useCallback, useEffect } from 'react';
import { View, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator, StyleSheet, Modal } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/StyledText';
import CustomHeader from '../../components/CustomHeader';
import EmptyState from '../../components/EmptyState';
import RideOptionSheet from '../../components/RideOptionSheet';
import RideCalendar from '../../components/RideCalendar';
import { useTheme } from '../../context/ThemeContext';
import { useLang } from '../../context/LangContext';
import { getRides } from '../../lib/api';
import {
  RIDE_AREA_GROUPS, RIDE_RESORTS, RIDE_ROLE_COLORS, areaLabel, resortLabel,
  rideWhenText, dayText, rideQuery, countByDay, dayKey,
} from '../../constants/rides';

export function RideCard({ ride, onPress, colors, t, lang }) {
  const styles = cardStyles(colors);
  const role = RIDE_ROLE_COLORS[ride.role] || RIDE_ROLE_COLORS.driver;
  const full = ride.status === 'full';
  return (
    <TouchableOpacity style={[styles.card, full && { opacity: 0.6 }]} onPress={onPress} activeOpacity={0.8} testID="ride-card">
      <View style={styles.topRow}>
        <View style={[styles.badge, { backgroundColor: role.bg }]}>
          <Text style={[styles.badgeText, { color: role.fg }]}>{t(`ride.${ride.role}`)}</Text>
        </View>
        {full && (
          <View style={[styles.badge, { backgroundColor: colors.inputBg }]}>
            <Text style={[styles.badgeText, { color: colors.textSecondary }]}>{t('ride.statusFull')}</Text>
          </View>
        )}
        {ride.isMine && <Text style={styles.mine}>{t('ride.mine')}</Text>}
      </View>
      <View style={styles.routeRow}>
        <Text style={styles.route} numberOfLines={1}>{areaLabel(ride.fromArea, lang)}</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.text} />
        <Text style={styles.route} numberOfLines={1}>{resortLabel(ride.toResort, lang)}</Text>
      </View>
      <View style={styles.metaRow}>
        <Text style={styles.when} numberOfLines={1}>{rideWhenText(ride, lang)}</Text>
        <Text style={styles.seats}>
          {ride.role === 'driver'
            ? t('ride.seatsLeft').replace('{n}', ride.seats)
            : t('ride.people').replace('{n}', ride.seats)}
        </Text>
      </View>
      {ride.role === 'driver' && ride.pricePerSeat != null && (
        <Text style={styles.price}>{t('ride.perSeat').replace('{n}', ride.pricePerSeat)}</Text>
      )}
    </TouchableOpacity>
  );
}

export default function RideListScreen({ route, navigation }) {
  const { groupId } = route.params || {};
  const { colors } = useTheme();
  const { t, lang } = useLang();
  const insets = useSafeAreaInsets();
  const styles = createStyles(colors);

  const [role, setRole] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [day, setDay] = useState(null); // Date (start of day) or null
  const [sheet, setSheet] = useState(null); // 'from' | 'to' | 'date' | null
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');


  const load = useCallback(async () => {
    try {
      // Every upcoming trip on this route in one request — the calendar dots and the
      // day filter both come from it, so they can never disagree
      const res = await getRides(groupId, rideQuery({ role, from, to }));
      if (res.success) { setRides(res.data?.rides || []); setError(''); }
      else setError(res.message || t('common.serverError'));
    } catch (e) {
      setError(e?.message || t('common.serverError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, role, from, to, t]);

  // Reload on focus (coming back from the form/detail) and whenever a filter changes
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { setLoading(true); }, [role, from, to]);

  const areaGroups = RIDE_AREA_GROUPS.map((g) => ({
    key: g.key, label: lang === 'en' ? g.en : g.ko,
    options: g.areas.map((a) => ({ key: a.key, label: lang === 'en' ? a.en : a.ko })),
  }));
  const resortGroups = [{ key: 'all', options: RIDE_RESORTS.map((r) => ({ key: r.key, label: lang === 'en' ? r.en : r.ko })) }];
  const anyFilter = role || from || to || day;
  const counts = countByDay(rides);
  const shown = day ? rides.filter((r) => dayKey(r.departAt) === dayKey(day)) : rides;

  const header = (
    <View>
    <View style={styles.filters}>
      <View style={styles.routeRow}>
        <TouchableOpacity style={styles.select} onPress={() => setSheet('from')} activeOpacity={0.8}>
          <Text style={[styles.selectText, !from && styles.placeholder]} numberOfLines={1}>
            {from ? areaLabel(from, lang) : t('ride.anyFrom')}
          </Text>
        </TouchableOpacity>
        <Ionicons name="arrow-forward" size={18} color={colors.text} />
        <TouchableOpacity style={styles.select} onPress={() => setSheet('to')} activeOpacity={0.8}>
          <Text style={[styles.selectText, !to && styles.placeholder]} numberOfLines={1}>
            {to ? resortLabel(to, lang) : t('ride.anyTo')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.segment}>
        {['', 'driver', 'passenger'].map((r) => (
          <TouchableOpacity
            key={r || 'all'}
            style={[styles.segItem, role === r && styles.segItemActive]}
            onPress={() => setRole(r)}
            activeOpacity={0.8}
          >
            <Text style={[styles.segText, role === r && styles.segTextActive]}>{t(r ? `ride.${r}` : 'ride.all')}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Date — a button; the calendar only opens when asked for */}
      <View style={styles.dateRow}>
        <TouchableOpacity style={[styles.dateBtn, !!day && styles.dateBtnOn]} onPress={() => setSheet('date')} activeOpacity={0.8} testID="ride-date">
          <Ionicons name="calendar-outline" size={17} color={day ? colors.primary : colors.textSecondary} />
          <Text style={[styles.dateText, day ? { color: colors.primary } : styles.placeholder]} numberOfLines={1}>
            {day ? dayText(day, lang) : t('ride.pickDay')}
          </Text>
          <Ionicons name="chevron-down" size={15} color={day ? colors.primary : colors.textSecondary} />
        </TouchableOpacity>
        {!!day && (
          <TouchableOpacity style={styles.dateClear} onPress={() => setDay(null)} hitSlop={8} accessibilityLabel={t('ride.anyDay')}>
            <Ionicons name="close" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {!!anyFilter && (
        <TouchableOpacity onPress={() => { setRole(''); setFrom(''); setTo(''); setDay(null); }} style={styles.reset}>
          <Ionicons name="refresh" size={13} color={colors.textSecondary} />
          <Text style={styles.resetText}>{t('ride.reset')}</Text>
        </TouchableOpacity>
      )}
    </View>
    {!loading && (
      <Text style={styles.listTitle}>
        {day ? dayText(day, lang) : t('ride.upcoming')} · {shown.length}
      </Text>
    )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CustomHeader navigation={navigation} title={t('ride.title')} />
      <FlatList
        data={loading ? [] : shown}
        keyExtractor={(r) => String(r.id)}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <RideCard
            ride={item} colors={colors} t={t} lang={lang}
            onPress={() => navigation.navigate('RideDetail', { groupId, rideId: item.id })}
          />
        )}
        ListEmptyComponent={loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
        ) : error ? (
          <EmptyState compact icon="alert-circle-outline" title={error} />
        ) : (
          <EmptyState
            compact icon="car-outline" title={t('ride.empty')} description={t('ride.emptyHint')}
            ctaLabel={t('ride.postCta')} onCtaPress={() => navigation.navigate('RideForm', { groupId })}
          />
        )}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      />

      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
        onPress={() => navigation.navigate('RideForm', { groupId })}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('ride.postCta')}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>

      <Modal visible={sheet === 'date'} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setSheet(null)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{t('ride.pickDay')}</Text>
              <TouchableOpacity onPress={() => setSheet(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <RideCalendar
              selected={day}
              onSelect={(d) => { setDay(d); setSheet(null); }}
              counts={counts}
              lang={lang}
              labels={{ prev: t('ride.prevMonth'), next: t('ride.nextMonth'), thisMonth: t('ride.thisMonth'), anyDay: t('ride.anyDay') }}
            />
          </View>
        </View>
      </Modal>

      <RideOptionSheet
        visible={sheet === 'from'} title={t('ride.from')} groups={areaGroups} value={from}
        anyLabel={t('ride.anyFrom')} onSelect={setFrom} onClose={() => setSheet(null)}
      />
      <RideOptionSheet
        visible={sheet === 'to'} title={t('ride.to')} groups={resortGroups} value={to}
        anyLabel={t('ride.anyTo')} onSelect={setTo} onClose={() => setSheet(null)}
      />
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  filters: {
    backgroundColor: colors.surface, margin: 14, padding: 14, borderRadius: 16, gap: 12,
    borderWidth: 1, borderColor: colors.border,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  select: {
    flex: 1, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10,
    backgroundColor: colors.inputBg,
  },
  selectText: { fontSize: 15, fontWeight: '600', color: colors.text },
  placeholder: { color: colors.textSecondary, fontWeight: '500' },
  segment: { flexDirection: 'row', backgroundColor: colors.inputBg, borderRadius: 10, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segItemActive: { backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  segTextActive: { color: colors.text, fontWeight: '800' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.inputBg,
    borderWidth: 1, borderColor: 'transparent',
  },
  dateBtnOn: { backgroundColor: colors.primary + '12', borderColor: colors.primary + '55' },
  dateText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  dateClear: { width: 40, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.inputBg },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 4 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  listTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginHorizontal: 18, marginBottom: 10 },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  resetText: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  fab: {
    position: 'absolute', right: 20,
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 6, elevation: 6,
  },
});

const cardStyles = (colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface, marginHorizontal: 14, marginBottom: 10, padding: 16, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border, gap: 8,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  mine: { marginLeft: 'auto', fontSize: 11, fontWeight: '700', color: colors.primary },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  route: { fontSize: 17, fontWeight: '800', color: colors.text, flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  when: { fontSize: 14, color: colors.text, flex: 1 },
  seats: { fontSize: 14, fontWeight: '700', color: colors.text },
  price: { fontSize: 13, fontWeight: '700', color: colors.primary },
});
