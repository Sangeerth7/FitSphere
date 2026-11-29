import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

export function Field({ label, style, inputStyle, ...props }) {
  return (
    <View style={[styles.wrapper, style]}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        style={[styles.input, inputStyle]}
        placeholderTextColor={Colors.textFaint}
        {...props}
      />
    </View>
  );
}

export function SelectRow({ label, value }) {
  return (
    <View style={styles.wrapper}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={styles.input}>
        <Text style={{ color: Colors.text, fontSize: 14 }}>{value || '—'}</Text>
      </View>
    </View>
  );
}

export default Field;

const styles = StyleSheet.create({
  wrapper: { gap: 5 },
  label: { fontSize: 12, fontWeight: '700', color: Colors.textSub, letterSpacing: 0.1 },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: Colors.text,
  },
});
