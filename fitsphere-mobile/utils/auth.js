import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = ['access', 'refresh', 'role', 'username', 'userId', 'memberId', 'trainerId'];

export async function saveTokens(data) {
  await AsyncStorage.multiSet([
    ['access',    data.access             || ''],
    ['refresh',   data.refresh            || ''],
    ['role',      data.role               || ''],
    ['username',  data.username           || ''],
    ['userId',    String(data.user_id    ?? '')],
    ['memberId',  String(data.member_id  ?? '')],
    ['trainerId', String(data.trainer_id ?? '')],
  ]);
}

export async function logout() {
  await AsyncStorage.multiRemove(KEYS);
}

export async function getToken() {
  return AsyncStorage.getItem('access');
}

export async function getRole() {
  return AsyncStorage.getItem('role') || '';
}

export async function getUsername() {
  return (await AsyncStorage.getItem('username')) || 'User';
}

export async function getMemberId() {
  const id = await AsyncStorage.getItem('memberId');
  return id ? Number(id) : null;
}

export async function isAuthenticated() {
  const token = await AsyncStorage.getItem('access');
  return Boolean(token);
}

export function homeForRole(role) {
  if (role === 'admin')   return '/(admin)';
  if (role === 'trainer') return '/(trainer)';
  return '/(member)';
}
