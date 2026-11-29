import { useEffect, useState } from 'react';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { getRole, isAuthenticated } from '../utils/auth';
import { Colors } from '../constants/theme';

export default function RootLayout() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!rootNavigationState?.key || ready) return;
    (async () => {
      try {
        const auth = await isAuthenticated();
        if (!auth) {
          router.replace('/login');
        } else {
          const role = await getRole();
          if (role === 'admin') router.replace('/(admin)');
          else if (role === 'trainer') router.replace('/(trainer)');
          else router.replace('/(member)');
        }
      } finally {
        setReady(true);
      }
    })();
  }, [rootNavigationState?.key, ready]);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
      {!ready && (
        <View style={[StyleSheet.absoluteFillObject, { backgroundColor: Colors.bg }]} />
      )}
    </View>
  );
}
