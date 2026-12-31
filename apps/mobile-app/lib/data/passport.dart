import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api_client.dart';
import '../shared/widgets.dart' show todayYmd;
import 'app_state.dart';
import 'models.dart';

/// One place on a trip: been there, or still to come.
class Stamp {
  Stamp.fromJson(Json j)
      : stopId = '${j['stopId']}',
        placeId = '${j['placeId'] ?? ''}',
        name = '${j['name'] ?? ''}',
        category = j['category'] as String?,
        date = '${j['date'] ?? ''}',
        dayNumber = (j['dayNumber'] as num?)?.toInt() ?? 1,
        stamped = j['stamped'] == true;
  final String stopId, placeId, name, date;
  final String? category;
  final int dayNumber;
  final bool stamped;
}

/// A trip's page in the passport.
class PassportPage {
  PassportPage.fromJson(Json j)
      : tripId = '${j['tripId']}',
        title = '${j['title'] ?? ''}',
        startDate = '${j['startDate'] ?? ''}',
        endDate = '${j['endDate'] ?? ''}',
        stamps = [for (final s in j['stamps'] as List? ?? const []) Stamp.fromJson((s as Map).cast<String, dynamic>())];
  final String tripId, title, startDate, endDate;
  final List<Stamp> stamps;
}

/// Every place ticked off on the account's trips.
class Passport {
  Passport.fromJson(Json j, {this.fromCache = false})
      : places = (j['places'] as num?)?.toInt() ?? 0,
        walkedKm = (j['walkedKm'] as num?)?.toDouble() ?? 0,
        mealsOut = (j['mealsOut'] as num?)?.toInt() ?? 0,
        pages = [for (final p in j['pages'] as List? ?? const []) PassportPage.fromJson((p as Map).cast<String, dynamic>())];
  final int places, mealsOut;
  final double walkedKm;
  final List<PassportPage> pages;

  /// The server couldn't be reached: this is how it was the last time.
  final bool fromCache;
}

final passportProvider = FutureProvider.autoDispose<Passport>((ref) async {
  final store = ref.read(storeProvider);
  try {
    final data = await ref.read(apiProvider).get('/passport', query: {'today': todayYmd()});
    final json = (data['passport'] as Map).cast<String, dynamic>();
    unawaited(store.setCachedPassport(json).catchError((_) {}));
    return Passport.fromJson(json);
  } on ApiException catch (e) {
    if (e.unauthorized) ref.read(sessionProvider.notifier).markSignedOut();
    final last = await store.cachedPassport();
    if (last == null) rethrow;
    return Passport.fromJson(last, fromCache: true);
  }
});
