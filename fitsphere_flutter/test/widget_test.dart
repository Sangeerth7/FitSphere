import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:fitsphere_flutter/main.dart';
import 'package:fitsphere_flutter/utils/workout_split.dart';
import 'package:fitsphere_flutter/widgets/member_qr_pass_card.dart';
import 'package:fitsphere_flutter/widgets/notification_bell_button.dart';
import 'package:fitsphere_flutter/widgets/workout_split_schedule.dart';

void main() {
  testWidgets('FitSphere renders login screen when unauthenticated', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const FitSphereApp());
    await tester.pumpAndSettle();

    expect(find.text('FitSphere'), findsOneWidget);
    expect(find.text('Sign in to your account'), findsOneWidget);
    expect(find.text('Create member account'), findsOneWidget);
  });

  test('groupExercisesByDay groups prefixed workout splits by day order', () {
    final groups = groupExercisesByDay([
      {'name': 'Barbell Row', 'sets': 4, 'reps': 10, 'notes': 'Day 2 (Tuesday - Back) - Squeeze lats'},
      {'name': 'Bench Press', 'sets': 4, 'reps': 8, 'notes': 'Day 1 (Monday - Chest) - Control eccentric'},
      {'name': 'Plank', 'sets': 3, 'reps': 45, 'notes': 'Core finisher'},
    ]);

    expect(groups.length, 3);
    expect(groups[0].dayNumber, 1);
    expect(groups[0].label, 'Monday · Chest');
    expect(groups[0].exercises.first['cue'], '- Control eccentric');
    expect(groups[1].dayNumber, 2);
    expect(groups[2].dayNumber, 99);
    expect(groups[2].label, 'Workout Routine');
  });

  testWidgets('WorkoutSplitSchedule switches day tabs cleanly', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: WorkoutSplitSchedule(
              exercises: [
                {'name': 'Bench Press', 'sets': 4, 'reps': 8, 'rest_seconds': 90, 'notes': 'Day 1 (Monday - Chest)'},
                {'name': 'Pull Up', 'sets': 3, 'reps': 10, 'rest_seconds': 60, 'notes': 'Day 2 (Tuesday - Back)'},
              ],
            ),
          ),
        ),
      ),
    );

    expect(find.text('Bench Press'), findsOneWidget);
    await tester.tap(find.text('Tue · Back'));
    await tester.pump();
    expect(find.text('Pull Up'), findsOneWidget);
  });

  testWidgets('MemberQrPassCard renders digital QR pass details', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: MemberQrPassCard(
              member: {
                'id': 7,
                'username': 'member1',
                'qr_token': '12345678-1234-1234-1234-1234567890ab',
                'qr_payload': 'FITSPHERE-MEMBER:12345678-1234-1234-1234-1234567890ab',
              },
              membershipStatus: 'active',
              planName: 'Gold Performance',
            ),
          ),
        ),
      ),
    );

    expect(find.text('My Digital Gym QR Pass'), findsOneWidget);
    expect(find.text('Gold Performance'), findsOneWidget);
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Pass ID: 12345678...'), findsOneWidget);
  });

  testWidgets('NotificationBellButton renders bell icon and unread badge', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          appBar: AppBar(
            actions: const [
              NotificationBellButton(
                isAdmin: true,
                initialUnreadCount: 3,
                autoFetch: false,
              ),
            ],
          ),
        ),
      ),
    );
    expect(find.byIcon(Icons.notifications_outlined), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
  });
}
