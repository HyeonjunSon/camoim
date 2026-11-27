// Bottom sheet with grouped option chips — used by the ski carpool screens to pick an
// origin area or a resort. Single select; an optional "any" chip clears the choice.
import { View, Modal, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './StyledText';
import { useTheme } from '../context/ThemeContext';

export default function RideOptionSheet({
  visible,
  title,
  groups,        // [{ key, label, options: [{ key, label }] }] — a single group may have no label
  value,
  anyLabel,      // When set, an extra chip that selects '' (no filter)
  onSelect,
  onClose,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = createStyles(colors);

  const chip = (key, label) => {
    const active = value === key;
    return (
      <TouchableOpacity
        key={key || '__any'}
        style={[styles.chip, active && styles.chipActive]}
        onPress={() => { onSelect(key); onClose(); }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="close">
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            {!!anyLabel && <View style={styles.chips}>{chip('', anyLabel)}</View>}
            {groups.map((g) => (
              <View key={g.key} style={{ marginTop: 12 }}>
                {!!g.label && <Text style={styles.groupLabel}>{g.label}</Text>}
                <View style={styles.chips}>{g.options.map((o) => chip(o.key, o.label))}</View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '80%', paddingTop: 16,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  groupLabel: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10,
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: 'transparent',
  },
  chipActive: { backgroundColor: colors.primary + '18', borderColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextActive: { color: colors.primary },
});
