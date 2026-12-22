import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:edutrack_parent/main.dart';

void main() {
  testWidgets('Renders EduTrack Launch Flow & Ghana +233 phone sign-in step',
      (WidgetTester tester) async {
    await tester.pumpWidget(const EduTrackParentApp(showLaunchInitially: false));
    await tester.pumpAndSettle();

    expect(find.text('Follow school life & pay fees safely'), findsOneWidget);
    expect(find.text('Continue with Ghana number'), findsOneWidget);

    await tester.tap(find.text('Continue with Ghana number'));
    await tester.pumpAndSettle();

    expect(find.text('Enter your phone number'), findsOneWidget);

    await tester.enterText(find.byType(TextField), '240000100');
    await tester.pumpAndSettle();

    expect(find.text('Send SMS code'), findsOneWidget);
  });
}
