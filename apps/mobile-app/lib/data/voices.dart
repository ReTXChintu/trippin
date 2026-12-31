/// How Trippin talks in notifications. The server knows the same four by name.
enum TrippinVoice {
  mix('Mix', 'A bit of each'),
  cheeky('Cheeky', 'The friend who’s always late'),
  hinglish('Hinglish', 'Chalo chalo, nikalna hai'),
  coach('Coach', 'Just the facts');

  const TrippinVoice(this.label, this.about);
  final String label, about;

  static TrippinVoice of(Object? name) => values.where((v) => v.name == name).firstOrNull ?? mix;
}

typedef Ping = ({String title, String body});

/// Picks the voice, and one of its lines: the same thing always gets the same line, so planning the
/// reminders again never changes what one says.
Ping _pick(TrippinVoice voice, TrippinVoice mix, String seed, {required List<Ping> cheeky, required List<Ping> hinglish, required Ping coach}) {
  final lines = switch (voice == TrippinVoice.mix ? mix : voice) { TrippinVoice.cheeky => cheeky, TrippinVoice.hinglish => hinglish, _ => [coach] };
  return lines[seed.codeUnits.fold(0, (a, b) => (a * 31 + b) & 0xffffff) % lines.length];
}

/// Time to set off. [away] is "45 min", [leave] and [arrive] are clock times.
Ping leavePing(TrippinVoice v, {required String place, required String leave, required String away, required String arrive, required String seed}) => _pick(
      v,
      TrippinVoice.cheeky,
      seed,
      cheeky: [
        (title: 'Leave by $leave. Yes, really', body: '$place is $away away, and it won’t come to you.'),
        (title: 'Shoes on. $leave is the plan', body: '$away to $place. One of you still can’t find their keys.'),
        (title: 'Wrap it up, leave by $leave', body: '$away to $place. Last bites, last selfies, go.'),
      ],
      hinglish: [
        (title: 'Chalo chalo, $leave pe nikalna hai', body: '$place $away door hai. Wahan $arrive tak pahunchna hai.'),
        (title: '$leave pe nikal lo', body: '$place bas $away door. Aaram se $arrive tak pahunch jaoge.'),
      ],
      coach: (title: 'Leave by $leave for $place', body: '$away on the way. You get there at $arrive.'),
    );

/// The ride back to bed.
Ping backPing(TrippinVoice v, {required String stay, required String leave, required String away, required String seed}) => _pick(
      v,
      TrippinVoice.coach,
      seed,
      cheeky: [(title: 'Bed is $away away', body: 'Leave by $leave and tomorrow-you says thanks.')],
      hinglish: [(title: 'Ab ghar chalein?', body: '$stay $away door hai. $leave pe nikal lo.')],
      coach: (title: 'Head back by $leave', body: '$away to $stay.'),
    );

/// The flight, train, bus or ferry home. Always said plainly: this one can't be missed.
Ping homePing({required String ride, required String leave, required String at}) => (title: 'Leave by $leave for your ${ride.toLowerCase()}', body: 'It goes at $at. Check you have your ID and your charger.');

/// The day in one look.
Ping morningPing(TrippinVoice v, {required String about, required String town, required int stops, required String first, required String firstAt, String? road, String? home, required String seed}) {
  final many = '$stops ${stops == 1 ? 'stop' : 'stops'}';
  return _pick(
    v,
    TrippinVoice.hinglish,
    seed,
    cheeky: [
      (title: about, body: '$many${home == null ? '' : ' and a bed at $home'}. $first is first, at $firstAt. Move.'),
      (title: 'Up you get', body: '$about today. Start at $first at $firstAt.'),
    ],
    hinglish: [
      (title: 'Utho, $town bula raha hai', body: 'Pehle $first, $firstAt.${home == null ? '' : ' Raat $home tak wapas.'}'),
      (title: 'Good morning! Aaj $many', body: 'Shuruaat $first se, $firstAt pe.'),
    ],
    coach: (title: 'Today: $many${road == null ? '' : ', $road on the road'}', body: 'Start at $first at $firstAt.${home == null ? '' : ' Back by $home.'}'),
  );
}

/// The night before a day that starts too early for a morning ping.
Ping earlyPing(TrippinVoice v, {required String leave, required String first, required String seed}) => _pick(
      v,
      TrippinVoice.cheeky,
      seed,
      cheeky: [(title: 'Early one tomorrow. Sorry', body: 'Leave by $leave for $first. Pack the bag tonight.')],
      hinglish: [(title: 'Kal jaldi uthna hai', body: '$leave pe nikalna hai, pehle $first. Bag aaj hi pack kar lo.')],
      coach: (title: 'Early start tomorrow: leave by $leave', body: '$first is first.'),
    );

/// An hour before the sun goes down.
Ping sunsetPing(TrippinVoice v, {required String place, required String at, required String seed}) => _pick(
      v,
      TrippinVoice.cheeky,
      seed,
      cheeky: [
        (title: 'The sun clocks off at $at', body: '$place has the seats. Phones down for the last two minutes.'),
        (title: 'Free show at $at', body: 'Find a good spot at $place. No tickets, no replays.'),
      ],
      hinglish: [(title: 'Suraj $at pe nikal jayega', body: '$place pe achhi jagah pakad lo.')],
      coach: (title: 'Sunset at $at', body: 'Best seen from $place. That’s in an hour.'),
    );

/// Days to go. [starts] is "Sat 23 January"; [todo] is what's left on the list.
Ping countdownPing(TrippinVoice v, {required String trip, required int days, required String starts, required int todo, required String seed}) {
  final left = todo == 0 ? '' : ' $todo ${todo == 1 ? 'thing' : 'things'} left on your list.';
  if (days == 1) {
    return _pick(
      v,
      TrippinVoice.cheeky,
      seed,
      cheeky: [(title: 'Tomorrow. Tomorrow!', body: '$trip is one sleep away.$left')],
      hinglish: [(title: 'Bas ek raat aur!', body: 'Kal se $trip.${todo == 0 ? '' : ' List mein $todo cheezein baaki hain.'}')],
      coach: (title: '$trip starts tomorrow', body: todo == 0 ? 'Everything on your list is done.' : left.trim()),
    );
  }
  return _pick(
    v,
    TrippinVoice.cheeky,
    seed,
    cheeky: [
      (title: days <= 7 ? 'Start drafting that out-of-office' : '$days sleeps to go', body: '$trip is $days days away.$left'),
    ],
    hinglish: [(title: 'Bas $days din aur!', body: '$trip, $starts se.${todo == 0 ? '' : ' List mein $todo cheezein baaki hain.'}')],
    coach: (title: '$days days to go', body: '$trip starts on $starts.$left'),
  );
}
