import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

export default function EmptyState({ icon: Icon, title = 'No records found', description }) {
  return (
    <View style={styles.wrapper}>
      {Icon && (
        <View style={styles.iconBox}>
          <Icon size={26} color={Colors.textFaint} />
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.desc}>{description}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 15, fontWeight: '700', color: Colors.textSub, textAlign: 'center' },
  desc: { fontSize: 13, color: Colors.textFaint, textAlign: 'center', marginTop: 6, lineHeight: 20 },
});
