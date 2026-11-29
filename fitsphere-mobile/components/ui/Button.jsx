import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

export default function Button({
  children,
  onPress,
  loading = false,
  variant = 'primary',
  disabled = false,
  style,
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        isPrimary ? styles.primary : styles.secondary,
        (pressed || disabled || loading) && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={isPrimary ? '#fff' : Colors.primary} />
      ) : typeof children === 'string' || typeof children === 'number' ? (
        <Text style={[styles.text, !isPrimary && styles.textSecondary]}>{children}</Text>
      ) : (
        children
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.lg,
    paddingVertical: 13,
    paddingHorizontal: 20,
    minHeight: 48,
    gap: 8,
  },
  primary: { backgroundColor: Colors.primary },
  secondary: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pressed: { opacity: 0.72 },
  text: { color: '#fff', fontWeight: '700', fontSize: 14, letterSpacing: 0.1 },
  textSecondary: { color: Colors.text },
});
