import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

const variants = {
  green:   { bg: Colors.primaryLight, text: Colors.primaryDark },
  emerald: { bg: '#d1fae5',          text: '#065f46'          },
  amber:   { bg: Colors.amberBg,     text: Colors.amber       },
  rose:    { bg: Colors.roseBg,      text: Colors.rose        },
  slate:   { bg: '#f1f5f9',          text: '#475569'          },
  sky:     { bg: Colors.skyBg,       text: Colors.sky         },
  violet:  { bg: Colors.violetBg,    text: Colors.violet      },
  red:     { bg: '#fff1f2',          text: '#e11d48'          },
};

export default function Badge({ children, variant = 'slate' }) {
  const color = variants[variant] || variants.slate;
  return (
    <View style={[styles.pill, { backgroundColor: color.bg }]}>
      <Text style={[styles.text, { color: color.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: Radius.full,
    paddingVertical: 3,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 11, fontWeight: '700' },
});
