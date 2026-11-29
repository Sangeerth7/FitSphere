import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';

export default function DataTable({ columns = [], rows = [], loading = false, empty = 'No records.' }) {
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={Colors.primary} />
      </View>
    );
  }

  if (!rows.length) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>{empty}</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        {/* Header */}
        <View style={[styles.row, styles.headerRow]}>
          {columns.map((col) => (
            <View key={col.key} style={[styles.cell, col.width && { width: col.width }]}>
              <Text style={styles.headerText}>{col.label}</Text>
            </View>
          ))}
        </View>
        {/* Rows */}
        {rows.map((row, idx) => (
          <View
            key={row.id ?? idx}
            style={[styles.row, idx % 2 === 0 ? styles.rowEven : styles.rowOdd]}
          >
            {columns.map((col) => (
              <View key={col.key} style={[styles.cell, col.width && { width: col.width }]}>
                {col.render ? (
                  col.render(row)
                ) : (
                  <Text style={styles.cellText} numberOfLines={1}>
                    {row[col.key] ?? '—'}
                  </Text>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: 32, alignItems: 'center' },
  emptyText: { fontSize: 13, color: Colors.textFaint },
  row: { flexDirection: 'row' },
  headerRow: { backgroundColor: Colors.surfaceAlt, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowEven: { backgroundColor: Colors.surface },
  rowOdd: { backgroundColor: Colors.surfaceAlt },
  cell: {
    minWidth: 110,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  headerText: { fontSize: 11, fontWeight: '700', color: Colors.textFaint, textTransform: 'uppercase', letterSpacing: 0.5 },
  cellText: { fontSize: 13, color: Colors.text },
});
