import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:fitsphere_flutter/main.dart';

void main() {
  testWidgets('FitSphere renders login screen when unauthenticated', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const FitSphereApp());
    await tester.pumpAndSettle();

    expect(find.text('FitSphere'), findsOneWidget);
    expect(find.text('Sign in to your account'), findsOneWidget);
    expect(find.text('Create member account'), findsOneWidget);
  });
}
