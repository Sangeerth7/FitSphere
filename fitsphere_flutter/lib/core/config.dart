/// Environment-configurable backend URL.
/// Override at build/run time with:
/// flutter run --dart-define=API_URL=http://192.168.1.5:8000/api/accounts/
const String apiBaseUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: 'http://192.168.1.5:8000/api/accounts/',
);
