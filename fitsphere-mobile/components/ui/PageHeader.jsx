import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../../constants/theme';

export default function PageHeader({ eyebrow, title, description }) {
  return (
    <View style={styles.wrapper}>
      {eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.desc}>{description}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 4, marginBottom: 4 },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: Colors.primary,
  },
  title: { fontSize: 22, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  desc: { fontSize: 13, color: Colors.textMuted, lineHeight: 20, marginTop: 2 },
});
