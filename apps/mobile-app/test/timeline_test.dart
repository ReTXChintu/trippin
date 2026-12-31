import 'package:flutter_test/flutter_test.dart';
import 'package:itinerary_planner/data/models.dart';
import 'package:itinerary_planner/data/plan.dart';
import 'package:itinerary_planner/features/trip/plan/timeline.dart';

Json stop(String id, String from, String to, {String type = 'visit', int travel = 0, double? km, bool sunset = false, String? name}) => {
      'id': id,
      'placeId': 'p-$id',
      'placeName': name ?? id,
      'arrivalTime': from,
      'departureTime': to,
      'stopType': type,
      'travelDurationMinutes': travel,
      'travelDistanceKm': km,
      'forSunset': sunset,
    };

Day day(List<Json> stops, {String? type}) => Day.fromJson({'dayNumber': 1, 'date': '2027-01-23', 'dayType': type, 'stops': stops});

void main() {
  final full = day([
    stop('breakfast', '09:00', '09:45', type: 'meal', travel: 10, km: 2.1),
    stop('fort', '10:15', '12:00', travel: 30, km: 14),
    stop('lunch', '13:00', '14:00', type: 'meal', travel: 12, km: 0.7),
    stop('beach', '17:00', '18:40', travel: 20, km: 6, sunset: true),
    stop('dinner', '19:15', '20:45', type: 'meal', travel: 15, km: 4),
    stop('bar', '23:30', '00:30', travel: 10, km: 3),
    stop('bed', '00:55', '00:55', type: 'return', travel: 25, km: 9),
  ]);

  test('each part of the day opens once, in order', () {
    final t = timelineOf(full, sunset: '18:25');
    expect([for (final b in t.blocks) if (b.opensPart) (b.stop.id, b.part)],
        [('breakfast', DayPart.morning), ('lunch', DayPart.afternoon), ('beach', DayPart.golden), ('dinner', DayPart.night)]);
  });

  test('times after midnight run on, and the way back is not a stop', () {
    final t = timelineOf(full, sunset: '18:25');
    expect(t.blocks.last.leave, 1470);
    expect(t.back!.arrive, 1495);
    expect(t.end, 1495);
    expect(t.stops, 6);
    expect(t.travel, 10 + 30 + 12 + 20 + 15 + 10 + 25);
  });

  test('says when to set off, but not for the first stop; short ways are walks', () {
    final t = timelineOf(full);
    expect(t.blocks[0].hop!.leaveAt, isNull);
    expect(t.blocks[1].hop!.leaveAt, 585);
    expect(t.blocks[2].hop!.walks, isTrue);
    expect(t.blocks[1].hop!.walks, isFalse);
  });

  test('a cab between cities has no number and counts as travel', () {
    final t = timelineOf(day([stop('cab', '09:30', '12:00', type: 'transfer'), stop('lunch', '12:20', '13:20', type: 'meal', travel: 20)]));
    expect([for (final b in t.blocks) b.number], [null, 1]);
    expect(t.travel, 170);
    expect(t.sky.first.travel, isTrue);
  });

  test('an evening that goes back to an earlier light stays in the evening', () {
    // Dinner at the end of golden hour, straight after the sunset stop.
    final t = timelineOf(day([stop('early', '20:00', '20:30'), stop('late', '18:30', '19:00', sunset: true)]), sunset: '18:25');
    expect(t.blocks[1].part, DayPart.night);
    expect(t.blocks[1].opensPart, isFalse);
  });

  test('free time and problems sit with the stop they belong to; a new order hides free time', () {
    final review = DayReview.fromJson({
      'dayNumber': 1,
      'verdict': 'Full',
      'sunset': '18:10',
      'gaps': [
        {'beforeStopId': 'beach', 'minutes': 180},
      ],
      'issues': [
        {'stopId': 'fort', 'level': 'note', 'text': 'small'},
        {'stopId': 'fort', 'level': 'bad', 'text': 'Shut'},
      ],
    });
    final t = timelineOf(full, review: review);
    expect(t.sunset, 1090);
    expect(t.blocks[3].gap!.minutes, 180);
    expect(t.blocks[1].issue!.text, 'Shut');
    final moved = timelineOf(full, review: review, order: ['fort', 'breakfast', 'lunch', 'beach', 'dinner', 'bar', 'bed']);
    expect(moved.blocks.first.stop.id, 'fort');
    expect(moved.blocks.every((b) => b.gap == null), isTrue);
  });

  test('empty day and meals not picked yet', () {
    expect(timelineOf(day([])).blocks, isEmpty);
    expect(timelineOf(day([])).end, 0);
  });

  test('a day is named after its two best-known stops, in the order you see them', () {
    final trip = TripBundle.fromJson({
      'trip': {
        'id': 't',
        'legs': [
          {'id': 'l', 'baseCity': 'Indore', 'dayTrips': [{'name': 'Ujjain', 'date': '2027-01-24'}]},
        ],
      },
      'places': [
        {'googlePlaceId': 'p-a', 'name': 'a', 'userRatingCount': 10},
        {'googlePlaceId': 'p-b', 'name': 'b', 'userRatingCount': 900},
        {'googlePlaceId': 'p-c', 'name': 'c', 'userRatingCount': 5000},
      ],
    });
    final d = day([stop('a', '09:00', '10:00', name: 'Small lane'), stop('b', '11:00', '12:00', name: 'Rajwada Palace, Indore'), stop('c', '13:00', '14:00', name: 'Lal Bagh - Museum')]);
    expect(dayTitle(trip, d), 'Rajwada Palace and Lal Bagh');
    expect(dayTitle(trip, Day.fromJson({'dayNumber': 2, 'date': '2027-01-24', 'legId': 'l', 'stops': []})), 'Day trip to Ujjain');
    expect(dayTitle(trip, day([])), 'A free day');
  });
}
