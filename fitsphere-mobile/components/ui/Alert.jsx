import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

const variants = {
  error:   { bg: Colors.roseBg,    text: Colors.rose    },
  success: { bg: Colors.primaryLight, text: Colors.primaryDark },
  warning: { bg: Colors.amberBg,   text: Colors.amber   },
  info:    { bg: Colors.skyBg,     text: Colors.sky     },
};

export default function Alert({ children, variant = 'error' }) {
  if (!children) return null;
  const color = variants[variant] || variants.error;
  return (
    <View style={[styles.box, { backgroundColor: color.bg }]}>
      <Text style={[styles.text, { color: color.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  text: { fontSize: 13, fontWeight: '500', lineHeight: 20 },
});
