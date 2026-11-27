// One ski carpool trip — route, time, seats, note, and the author's actions
// (edit / mark full / close / delete) or a 1:1 chat button for everyone else.
import { useState, useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/StyledText';
import CustomHeader from '../../components/CustomHeader';
import EmptyState from '../../components/EmptyState';
import { useTheme } from '../../context/ThemeContext';
import { useLang } from '../../context/LangContext';
import { getRide, setRideStatus, deleteRide, startChat } from '../../lib/api';
import { RIDE_ROLE_COLORS, areaLabel, resortLabel, rideWhenText, dayText, timeText } from '../../constants/rides';

export default function RideDetailScreen({ route, navigation }) {
  const { groupId, rideId } = route.params || {};
  const { colors } = useTheme();
  const { t, lang } = useLang();
  const insets = useSafeAreaInsets();
  const styles = createStyles(colors);

  const [ride, setRide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await getRide(groupId, rideId);
      setRide(res.success ? res.data : null);
    } catch {
      setRide(null);
    } finally {
      setLoading(false);
    }
  }, [groupId, rideId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (fn) => {
    setBusy(true);
    try {
      const res = await fn();
      if (!res?.success) Alert.alert('', res?.message || t('common.serverError'));
      return res;
    } catch (e) {
      Alert.alert('', e?.message || t('common.serverError'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onChat = async () => {
    const res = await run(() => startChat(ride.author.id));
    if (res?.success && res.data) navigation.navigate('ChatRoom', { roomId: res.data.id, other: res.data.other });
  };

  const onStatus = async (status) => {
    const res = await run(() => setRideStatus(groupId, rideId, status));
    if (res?.success) {
      if (status === 'closed') navigation.goBack();
      else setRide((r) => ({ ...r, status }));
    }
  };

  const confirm = (message, onOk) => Alert.alert('', message, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: 'OK', style: 'destructive', onPress: onOk },
  ]);

  const onDelete = () => confirm(t('ride.deleteConfirm'), async () => {
    const res = await run(() => deleteRide(groupId, rideId));
    if (res?.success) navigation.goBack();
  });

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  if (!ride) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <CustomHeader navigation={navigation} title={t('ride.title')} />
        <EmptyState icon="car-outline" title={t('ride.notFound')} />
      </View>
    );
  }

  const roleColor = RIDE_ROLE_COLORS[ride.role] || RIDE_ROLE_COLORS.driver;
  const isDriver = ride.role === 'driver';
  const facts = [
    {
      icon: 'people-outline',
      label: isDriver ? t('ride.seatsDriver') : t('ride.seatsPassenger'),
      value: isDriver ? t('ride.seatsLeft').replace('{n}', ride.seats) : t('ride.people').replace('{n}', ride.seats),
    },
    isDriver && {
      icon: 'cash-outline', label: t('ride.price'),
      value: ride.pricePerSeat != null ? t('ride.perSeat').replace('{n}', ride.pricePerSeat) : t('ride.priceFree'),
    },
    (ride.skis > 0 || ride.luggage > 0) && {
      icon: 'snow-outline', label: `${t('ride.gearSkis')} · ${t('ride.gearLuggage')}`,
      value: `${ride.skis} · ${ride.luggage}`,
    },
    !!ride.fromSpot && { icon: 'location-outline', label: t('ride.fromSpot'), value: ride.fromSpot },
    !!ride.returnAt && {
      icon: 'return-down-back-outline', label: t('ride.returnTrip'),
      value: `${dayText(ride.returnAt, lang)} ${timeText(ride.returnAt)}`,
    },
  ].filter(Boolean);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CustomHeader navigation={navigation} title={t('ride.title')} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120, gap: 12 }}>
        <View style={styles.card}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: roleColor.bg }]}>
              <Text style={[styles.badgeText, { color: roleColor.fg }]}>{t(`ride.${ride.role}`)}</Text>
            </View>
            {ride.status !== 'open' && (
              <View style={[styles.badge, { backgroundColor: colors.inputBg }]}>
                <Text style={[styles.badgeText, { color: colors.textSecondary }]}>
                  {t(ride.status === 'full' ? 'ride.statusFull' : 'ride.statusClosed')}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.routeRow}>
            <Text style={styles.route}>{areaLabel(ride.fromArea, lang)}</Text>
            <Ionicons name="arrow-forward" size={20} color={colors.text} />
            <Text style={styles.route}>{resortLabel(ride.toResort, lang)}</Text>
          </View>
          <Text style={styles.when}>{rideWhenText(ride, lang)}</Text>
        </View>

        <View style={styles.card}>
          {facts.map((f) => (
            <View key={f.label} style={styles.factRow}>
              <Ionicons name={f.icon} size={18} color={colors.textSecondary} />
              <Text style={styles.factLabel}>{f.label}</Text>
              <Text style={styles.factValue}>{f.value}</Text>
            </View>
          ))}
          {!!ride.note && <Text style={styles.note}>{ride.note}</Text>}
        </View>

        <View style={[styles.card, styles.authorRow]}>
          {ride.author.avatarUrl ? (
            <Image source={{ uri: ride.author.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: colors.inputBg, alignItems: 'center', justifyContent: 'center' }]}>
              <Ionicons name="person" size={18} color={colors.textSecondary} />
            </View>
          )}
          <Text style={styles.author}>{ride.author.nickname}</Text>
        </View>

        <Text style={styles.safety}>{t('ride.safety')}</Text>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        {ride.isMine ? (
          <>
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.ghostBtn} disabled={busy}
                onPress={() => navigation.navigate('RideForm', { groupId, ride })}>
                <Text style={styles.ghostText}>{t('ride.edit')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ghostBtn} disabled={busy}
                onPress={() => onStatus(ride.status === 'full' ? 'open' : 'full')}>
                <Text style={styles.ghostText}>{t(ride.status === 'full' ? 'ride.markOpen' : 'ride.markFull')}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.ghostBtn} disabled={busy}
                onPress={() => confirm(t('ride.closeConfirm'), () => onStatus('closed'))}>
                <Text style={styles.ghostText}>{t('ride.close')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ghostBtn} disabled={busy} onPress={onDelete}>
                <Text style={[styles.ghostText, { color: colors.danger }]}>{t('ride.delete')}</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <View style={styles.btnRow}>
            {ride.canModerate && (
              <TouchableOpacity style={[styles.ghostBtn, { flex: 0, paddingHorizontal: 18 }]} disabled={busy} onPress={onDelete}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.primaryBtn} disabled={busy || !ride.author.id} onPress={onChat} testID="ride-chat">
              <Ionicons name="chatbubble-ellipses" size={18} color={colors.white} />
              <Text style={styles.primaryText}>{t('ride.chat')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border },
  badgeRow: { flexDirection: 'row', gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  routeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  route: { fontSize: 21, fontWeight: '800', color: colors.text },
  when: { fontSize: 15, color: colors.text },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  factLabel: { fontSize: 14, color: colors.textSecondary, flex: 1 },
  factValue: { fontSize: 14, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' },
  note: { fontSize: 14, color: colors.text, lineHeight: 21, marginTop: 4 },
  authorRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  author: { fontSize: 15, fontWeight: '700', color: colors.text },
  safety: { fontSize: 12, color: colors.textSecondary, lineHeight: 18, paddingHorizontal: 4 },
  bottomBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, gap: 8,
    backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  btnRow: { flexDirection: 'row', gap: 8 },
  ghostBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.inputBg,
  },
  ghostText: { fontSize: 14, fontWeight: '700', color: colors.text },
  primaryBtn: {
    flex: 1, flexDirection: 'row', gap: 6, paddingVertical: 14, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary,
  },
  primaryText: { fontSize: 15, fontWeight: '700', color: colors.white },
});
