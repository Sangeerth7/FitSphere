import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Shadow } from '../../constants/theme';

export default function StatCard({ icon: Icon, label, value, iconColor, iconBg }) {
  const isLoading = value === undefined;
  return (
    <View style={[styles.card, Shadow.card]}>
      <View style={[styles.iconBox, { backgroundColor: iconBg || Colors.primaryLight }]}>
        {Icon && <Icon size={18} color={iconColor || Colors.primary} />}
      </View>
      {isLoading ? (
        <View style={styles.skeleton} />
      ) : (
        <Text style={styles.value}>
          {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
        </Text>
      )}
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 10,
    minWidth: 140,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  label: { fontSize: 12, color: Colors.textFaint, marginTop: -4 },
  skeleton: {
    width: 64,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Colors.borderLight,
  },
});
