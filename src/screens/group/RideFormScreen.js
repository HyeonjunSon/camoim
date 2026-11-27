// Create / edit a ski carpool trip. route.params.ride means edit mode.
// Date and time use chip rows instead of a native picker, so this ships over OTA (no new native module).
import { useState, useMemo } from 'react';
import { View, ScrollView, TouchableOpacity, Switch, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/StyledText';
import CustomHeader from '../../components/CustomHeader';
import RideOptionSheet from '../../components/RideOptionSheet';
import { useTheme } from '../../context/ThemeContext';
import { useLang } from '../../context/LangContext';
import { createRide, updateRide } from '../../lib/api';
import {
  RIDE_AREA_GROUPS, RIDE_RESORTS, RIDE_LIMITS, RIDE_TIME_SLOTS, areaLabel, resortLabel,
  dayText, timeText, upcomingDays, startOfDay, combineDayTime, addDays,
} from '../../constants/rides';

function Stepper({ value, onChange, min, max, styles, colors }) {
  return (
    <View style={styles.stepper}>
      <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        <Ionicons name="remove" size={18} color={value <= min ? colors.border : colors.text} />
      </TouchableOpacity>
      <Text style={styles.stepValue}>{value}</Text>
      <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        <Ionicons name="add" size={18} color={value >= max ? colors.border : colors.text} />
      </TouchableOpacity>
    </View>
  );
}

export default function RideFormScreen({ route, navigation }) {
  const { groupId, ride: editing } = route.params || {};
  const { colors } = useTheme();
  const { t, lang } = useLang();
  const insets = useSafeAreaInsets();
  const styles = createStyles(colors);

  const days = useMemo(() => upcomingDays(90), []);
  const initDepart = editing ? new Date(editing.departAt) : null;
  const initReturn = editing?.returnAt ? new Date(editing.returnAt) : null;

  const [role, setRole] = useState(editing?.role || 'driver');
  const [fromArea, setFromArea] = useState(editing?.fromArea || '');
  const [toResort, setToResort] = useState(editing?.toResort || '');
  const [fromSpot, setFromSpot] = useState(editing?.fromSpot || '');
  const [day, setDay] = useState(initDepart ? startOfDay(initDepart) : null);
  const [time, setTime] = useState(initDepart ? timeText(initDepart) : '07:00');
  const [flexible, setFlexible] = useState(!!editing?.flexible);
  // Return: 'none' | 'same' (same day as departure) | 'other'
  const [returnMode, setReturnMode] = useState(
    !initReturn ? 'none' : (initDepart && startOfDay(initReturn).getTime() === startOfDay(initDepart).getTime() ? 'same' : 'other')
  );
  const [returnDay, setReturnDay] = useState(initReturn ? startOfDay(initReturn) : null);
  const [returnTime, setReturnTime] = useState(initReturn ? timeText(initReturn) : '17:00');
  const [seats, setSeats] = useState(editing?.seats || (editing?.role === 'passenger' ? 1 : 3));
  const [price, setPrice] = useState(editing?.pricePerSeat != null ? String(editing.pricePerSeat) : '');
  const [skis, setSkis] = useState(editing?.skis || 0);
  const [luggage, setLuggage] = useState(editing?.luggage || 0);
  const [note, setNote] = useState(editing?.note || '');
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(false);

  const areaGroups = RIDE_AREA_GROUPS.map((g) => ({
    key: g.key, label: lang === 'en' ? g.en : g.ko,
    options: g.areas.map((a) => ({ key: a.key, label: lang === 'en' ? a.en : a.ko })),
  }));
  const resortGroups = [{ key: 'all', options: RIDE_RESORTS.map((r) => ({ key: r.key, label: lang === 'en' ? r.en : r.ko })) }];
  const today = startOfDay(new Date()).getTime();
  // A saved trip's day may be outside the 90-day row only if the row moved on; keep it selectable
  const dayOptions = day && !days.some((d) => d.getTime() === day.getTime()) ? [day, ...days] : days;
  const returnDays = day ? Array.from({ length: 14 }, (_, i) => addDays(day, i + 1)) : [];

  const submit = async () => {
    if (!fromArea) return Alert.alert('', t('ride.pickFrom'));
    if (!toResort) return Alert.alert('', t('ride.pickTo'));
    if (!day) return Alert.alert('', t('ride.pickDate'));
    // Flexible trips are stored at noon (the server keeps them listed for the rest of that day)
    const departAt = combineDayTime(day, flexible ? '12:00' : time);
    let returnAt = null;
    if (returnMode === 'same') returnAt = combineDayTime(day, returnTime);
    if (returnMode === 'other') {
      if (!returnDay) return Alert.alert('', t('ride.pickDate'));
      returnAt = combineDayTime(returnDay, returnTime);
    }
    const body = {
      role, fromArea, toResort, fromSpot: fromSpot.trim(),
      departAt: departAt.toISOString(),
      returnAt: returnAt ? returnAt.toISOString() : null,
      flexible, seats, skis, luggage, note: note.trim(),
      pricePerSeat: role === 'driver' && price.trim() !== '' ? Number(price) : null,
    };
    setSaving(true);
    try {
      const res = editing ? await updateRide(groupId, editing.id, body) : await createRide(groupId, body);
      if (res.success) navigation.goBack();
      else Alert.alert('', res.message || t('common.serverError'));
    } catch (e) {
      Alert.alert('', e?.message || t('common.serverError'));
    } finally {
      setSaving(false);
    }
  };

  const chipRow = (items, isActive, onPress, render) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {items.map((it) => {
        const active = isActive(it);
        return (
          <TouchableOpacity key={String(it.getTime ? it.getTime() : it)} style={[styles.chip, active && styles.chipActive]} onPress={() => onPress(it)}>
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{render(it)}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
  const dayLabel = (d) => (d.getTime() === today ? t('ride.today') : dayText(d, lang));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CustomHeader navigation={navigation} title={editing ? t('ride.editTitle') : t('ride.formTitle')} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={styles.roleRow}>
            {['driver', 'passenger'].map((r) => (
              <TouchableOpacity key={r} style={[styles.roleBtn, role === r && styles.roleBtnActive]} onPress={() => setRole(r)} activeOpacity={0.85}>
                <Ionicons name={r === 'driver' ? 'car-sport' : 'hand-left'} size={16} color={role === r ? colors.white : colors.text} />
                <Text style={[styles.roleText, role === r && { color: colors.white }]}>{t(r === 'driver' ? 'ride.iAmDriver' : 'ride.iAmPassenger')}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>{t('ride.route')}</Text>
            <View style={styles.routeRow}>
              <TouchableOpacity style={styles.select} onPress={() => setSheet('from')}>
                <Text style={[styles.selectText, !fromArea && styles.placeholder]} numberOfLines={1}>
                  {fromArea ? areaLabel(fromArea, lang) : t('ride.from')}
                </Text>
              </TouchableOpacity>
              <Ionicons name="arrow-forward" size={18} color={colors.text} />
              <TouchableOpacity style={styles.select} onPress={() => setSheet('to')}>
                <Text style={[styles.selectText, !toResort && styles.placeholder]} numberOfLines={1}>
                  {toResort ? resortLabel(toResort, lang) : t('ride.to')}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input} value={fromSpot} onChangeText={setFromSpot}
              placeholder={t('ride.fromSpotPh')} placeholderTextColor={colors.textSecondary}
              maxLength={RIDE_LIMITS.spotMax}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>{t('ride.date')}</Text>
            {chipRow(dayOptions, (d) => day && d.getTime() === day.getTime(), (d) => {
              setDay(d);
              if (returnDay && returnDay <= d) setReturnDay(null);
            }, dayLabel)}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>{t('ride.flexible')}</Text>
              <Switch value={flexible} onValueChange={setFlexible} trackColor={{ false: colors.border, true: colors.primary }} />
            </View>
            {!flexible && (
              <>
                <Text style={styles.subLabel}>{t('ride.time')}</Text>
                {chipRow(RIDE_TIME_SLOTS, (s) => s === time, setTime, (s) => s)}
              </>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>{t('ride.returnTrip')}</Text>
            <View style={styles.segment}>
              {['none', 'same', 'other'].map((m) => (
                <TouchableOpacity key={m} style={[styles.segItem, returnMode === m && styles.segItemActive]} onPress={() => setReturnMode(m)}>
                  <Text style={[styles.segText, returnMode === m && styles.segTextActive]}>
                    {t(m === 'none' ? 'ride.returnNone' : m === 'same' ? 'ride.returnSameDay' : 'ride.returnDate')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {returnMode === 'other' && (
              day
                ? chipRow(returnDays, (d) => returnDay && d.getTime() === returnDay.getTime(), setReturnDay, (d) => dayText(d, lang))
                : <Text style={styles.hint}>{t('ride.pickDate')}</Text>
            )}
            {returnMode !== 'none' && (
              <>
                <Text style={styles.subLabel}>{t('ride.returnTime')}</Text>
                {chipRow(RIDE_TIME_SLOTS, (s) => s === returnTime, setReturnTime, (s) => s)}
              </>
            )}
          </View>

          <View style={styles.section}>
            <View style={styles.inlineRow}>
              <Text style={styles.label}>{role === 'driver' ? t('ride.seatsDriver') : t('ride.seatsPassenger')}</Text>
              <Stepper value={seats} onChange={setSeats} min={1} max={RIDE_LIMITS.seatsMax} styles={styles} colors={colors} />
            </View>
            <View style={styles.inlineRow}>
              <Text style={styles.label}>{t('ride.gearSkis')}</Text>
              <Stepper value={skis} onChange={setSkis} min={0} max={RIDE_LIMITS.gearMax} styles={styles} colors={colors} />
            </View>
            <View style={styles.inlineRow}>
              <Text style={styles.label}>{t('ride.gearLuggage')}</Text>
              <Stepper value={luggage} onChange={setLuggage} min={0} max={RIDE_LIMITS.gearMax} styles={styles} colors={colors} />
            </View>
            {role === 'driver' && (
              <>
                <Text style={styles.subLabel}>{t('ride.price')}</Text>
                <TextInput
                  style={styles.input} value={price}
                  onChangeText={(v) => setPrice(v.replace(/[^0-9]/g, '').slice(0, 3))}
                  keyboardType="number-pad" placeholder="30" placeholderTextColor={colors.textSecondary}
                />
              </>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>{t('ride.note')}</Text>
            <TextInput
              style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]} value={note} onChangeText={setNote}
              placeholder={t('ride.notePh')} placeholderTextColor={colors.textSecondary}
              multiline maxLength={RIDE_LIMITS.noteMax}
            />
          </View>

          <Text style={styles.hint}>{t('ride.safety')}</Text>

          <TouchableOpacity style={[styles.submit, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving} testID="ride-submit">
            {saving ? <ActivityIndicator color={colors.white} /> : (
              <Text style={styles.submitText}>{editing ? t('ride.save') : t('ride.submit')}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <RideOptionSheet visible={sheet === 'from'} title={t('ride.from')} groups={areaGroups} value={fromArea}
        onSelect={setFromArea} onClose={() => setSheet(null)} />
      <RideOptionSheet visible={sheet === 'to'} title={t('ride.to')} groups={resortGroups} value={toResort}
        onSelect={setToResort} onClose={() => setSheet(null)} />
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  roleRow: { flexDirection: 'row', gap: 8 },
  roleBtn: {
    flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  roleBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  roleText: { fontSize: 14, fontWeight: '700', color: colors.text },
  section: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.border },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  subLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  hint: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  select: { flex: 1, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.inputBg },
  selectText: { fontSize: 15, fontWeight: '600', color: colors.text },
  placeholder: { color: colors.textSecondary, fontWeight: '500' },
  input: {
    backgroundColor: colors.inputBg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12,
    fontSize: 15, color: colors.text,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.inputBg },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextActive: { color: colors.white },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 14, color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.inputBg, borderRadius: 10, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segItemActive: { backgroundColor: colors.surface },
  segText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  segTextActive: { color: colors.text, fontWeight: '800' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.inputBg, borderRadius: 10 },
  stepBtn: { paddingHorizontal: 14, paddingVertical: 8 },
  stepValue: { minWidth: 28, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.text },
  submit: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  submitText: { color: colors.white, fontSize: 16, fontWeight: '800' },
});
