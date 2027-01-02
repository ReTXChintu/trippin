// Opening the app when the phone can't give back the saved sign-in: it opens at sign-in, and never
// stays on the loading circle.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:itinerary_planner/data/app_state.dart';
import 'package:itinerary_planner/data/models.dart';
import 'package:itinerary_planner/data/offline_store.dart';
import 'package:itinerary_planner/main.dart';

const _secure = MethodChannel('plugins.it_nomads.com/flutter_secure_storage');

class _Store extends OfflineStore {
  _Store(this.user);
  final Future<Json?> Function() user;
  @override
  Future<Json?> cachedUser() => user();
  @override
  Future<List<SavedTrip>> savedTrips() async => const [];
}

void main() {
  setUpAll(() => dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=http://example.test\nOIDC_ISSUER=https://id.example.test'));

  Future<void> open(WidgetTester tester, Future<Object?> Function(MethodCall call) storage, {Future<Json?> Function()? user}) async {
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(_secure, storage);
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(_secure, null));
    final container = ProviderContainer(overrides: [storeProvider.overrideWithValue(_Store(user ?? () async => {'id': 'u1', 'name': 'Asha Rao'}))]);
    addTearDown(container.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: container, child: const TrippinApp()));
    await tester.pump(const Duration(seconds: 11));
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('a sign-in restored without its key opens the app at sign-in', (tester) async {
    await open(tester, (_) async => throw PlatformException(code: 'Exception encountered', message: 'read', details: 'javax.crypto.BadPaddingException'));
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
  });

  testWidgets("so does a phone whose storage doesn't answer", (tester) async {
    await open(tester, (_) => Completer<Object?>().future);
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
  });

  testWidgets("and one that can't read who was signed in", (tester) async {
    await open(tester, (_) async => 'token', user: () async => throw const FormatException('broken'));
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
  });
}
