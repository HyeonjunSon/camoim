// Month calendar for the ski carpool board. Days with trips get a dot; past days are
// disabled; tapping the selected day again clears the filter.
import { useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from './StyledText';
import { useTheme } from '../context/ThemeContext';
import { monthMatrix, monthTitle, WEEKDAY_HEADERS, dayKey, startOfDay } from '../constants/rides';

const MONTHS_AHEAD = 5; // The API accepts trips up to 180 days out

export default function RideCalendar({ selected, onSelect, counts = {}, lang, labels }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const today = startOfDay(new Date());
  const [anchor, setAnchor] = useState(() => {
    const base = selected || today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const monthOffset = (anchor.getFullYear() - today.getFullYear()) * 12 + anchor.getMonth() - today.getMonth();
  const canPrev = monthOffset > 0;
  const canNext = monthOffset < MONTHS_AHEAD;
  const shift = (n) => setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + n, 1));
  const selectedKey = selected ? dayKey(selected) : '';
  const todayKey = dayKey(today);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => shift(-1)} disabled={!canPrev} hitSlop={10} accessibilityLabel={labels.prev}>
          <Ionicons name="chevron-back" size={20} color={canPrev ? colors.text : colors.border} />
        </TouchableOpacity>
        <Text style={styles.title}>{monthTitle(anchor, lang)}</Text>
        <TouchableOpacity onPress={() => shift(1)} disabled={!canNext} hitSlop={10} accessibilityLabel={labels.next}>
          <Ionicons name="chevron-forward" size={20} color={canNext ? colors.text : colors.border} />
        </TouchableOpacity>
      </View>

      <View style={styles.row}>
        {WEEKDAY_HEADERS[lang === 'en' ? 'en' : 'ko'].map((w, i) => (
          <Text key={w} style={[styles.weekday, i === 0 && { color: '#DC2626' }, i === 6 && { color: '#2563EB' }]}>{w}</Text>
        ))}
      </View>

      {monthMatrix(anchor).map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((d, di) => {
            if (!d) return <View key={di} style={styles.cell} />;
            const key = dayKey(d);
            const past = d < today;
            const on = key === selectedKey;
            const has = !!counts[key];
            return (
              <TouchableOpacity
                key={key}
                style={styles.cell}
                disabled={past}
                onPress={() => onSelect(on ? null : d)}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: past }}
              >
                <View style={[styles.day, on && styles.dayOn, !on && key === todayKey && styles.dayToday]}>
                  <Text style={[styles.dayText, past && styles.dayPast, on && styles.dayTextOn]}>{d.getDate()}</Text>
                  <View style={[styles.dot, has && { backgroundColor: on ? colors.white : colors.primary }]} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      <View style={styles.footer}>
        <TouchableOpacity onPress={() => setAnchor(new Date(today.getFullYear(), today.getMonth(), 1))}>
          <Text style={styles.footerLink}>{labels.thisMonth}</Text>
        </TouchableOpacity>
        {!!selected && (
          <TouchableOpacity onPress={() => onSelect(null)}>
            <Text style={styles.footerMuted}>{labels.anyDay}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  card: { gap: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: colors.textSecondary, paddingBottom: 4 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  day: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.primary },
  dayToday: { borderWidth: 1, borderColor: colors.primary + '66' },
  dayText: { fontSize: 14, fontWeight: '600', color: colors.text },
  dayTextOn: { color: colors.white },
  dayPast: { color: colors.border },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 3, backgroundColor: 'transparent' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, paddingHorizontal: 4 },
  footerLink: { fontSize: 12, fontWeight: '700', color: colors.primary },
  footerMuted: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
});
