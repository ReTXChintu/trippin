import '../../../data/models.dart';
import '../../../shared/icons.dart';

/// What a place is, in the few groups people think in: an icon, a word, and which filter it's under.
enum PlaceGroup {
  beach('Beaches', TIcons.beach),
  history('Forts and history', TIcons.fort),
  worship('Temples and churches', TIcons.sight),
  nature('Nature', TIcons.sun),
  market('Markets', TIcons.market),
  food('Food', TIcons.eat),
  night('Nights out', TIcons.music),
  other('Sights', TIcons.pin);

  const PlaceGroup(this.label, this.icon);
  final String label;
  final TIconData icon;
}

/// The planner's words for places (place-profile.ts), as people say them.
const _kinds = <String, (String, PlaceGroup)>{
  'temple': ('Temple', PlaceGroup.worship),
  'church': ('Church', PlaceGroup.worship),
  'museum': ('Museum', PlaceGroup.history),
  'gallery': ('Gallery', PlaceGroup.history),
  'palace': ('Palace', PlaceGroup.history),
  'fort': ('Fort', PlaceGroup.history),
  'monument': ('Monument', PlaceGroup.history),
  'viewpoint': ('Viewpoint', PlaceGroup.nature),
  'beach': ('Beach', PlaceGroup.beach),
  'waterside': ('By the water', PlaceGroup.nature),
  'waterfall': ('Waterfall', PlaceGroup.nature),
  'park': ('Park', PlaceGroup.nature),
  'wildlife': ('Wildlife', PlaceGroup.nature),
  'island': ('Island', PlaceGroup.nature),
  'cave': ('Caves', PlaceGroup.history),
  'themepark': ('Theme park', PlaceGroup.other),
  'market': ('Market', PlaceGroup.market),
  'nightmarket': ('Night market', PlaceGroup.market),
  'mall': ('Mall', PlaceGroup.market),
  'bar': ('Bar', PlaceGroup.night),
  'cafe': ('Café', PlaceGroup.food),
  'restaurant': ('Restaurant', PlaceGroup.food),
  'spa': ('Spa', PlaceGroup.other),
};

/// A trip saved by an older version has no kinds: read it from the category and the name.
String _guess(String text) {
  final t = text.toLowerCase();
  bool has(String p) => RegExp(p).hasMatch(t);
  if (has(r'\bbeach')) return 'beach';
  if (has(r'\bfort\b')) return 'fort';
  if (has(r'temple|mandir|mosque|masjid|dargah|gurudwara|worship|spiritual|jyotirling')) return 'temple';
  if (has(r'church|cathedral|basilica')) return 'church';
  if (has(r'palace|mahal|wada\b|haveli')) return 'palace';
  if (has(r'museum')) return 'museum';
  if (has(r'\bghat\b|lake|river|sangam')) return 'waterside';
  if (has(r'falls|waterfall')) return 'waterfall';
  if (has(r'market|bazaar|bazar|shopping')) return 'market';
  if (has(r'park|garden|nature|hill|valley')) return 'park';
  if (has(r'\bbar\b|pub|club|nightlife')) return 'bar';
  if (has(r'cafe|café|coffee|bakery')) return 'cafe';
  if (has(r'restaurant|food|dhaba|kitchen')) return 'restaurant';
  if (has(r'histor|monument|chhatri|tomb')) return 'monument';
  return 'sight';
}

/// "Beach", "Fort"… and the group it belongs to.
({String label, PlaceGroup group}) placeLook({String? kind, String? category, String name = ''}) {
  final (label, group) = _kinds[kind ?? _guess('$name ${category ?? ''}')] ?? ('Sight', PlaceGroup.other);
  return (label: label, group: group);
}

({String label, PlaceGroup group}) lookOfPlace(Place p) => placeLook(kind: p.kind, category: p.category, name: p.name);

/// A stop's icon: the way for transfers, a bed for going back, else what the place is.
TIconData stopIcon(Stop s, Place? place) => switch (s.kind) {
      StopKind.meal => TIcons.eat,
      StopKind.ret => TIcons.bed,
      StopKind.transfer => TIcons.cab,
      StopKind.visit => placeLook(kind: place?.kind, category: s.category, name: s.name).group.icon,
    };

/// How you get around, for the little rows between stops.
TIconData wayIcon(String transport, int minutes, double? km) {
  if (km != null && km < 1 || transport == 'Walking') return TIcons.walk;
  return TIcons.cab;
}

/// "₹1,200": rupees with Indian commas, other currencies with their code.
String money(num amount, String currency) {
  final n = amount.round();
  final s = '$n';
  if (currency == 'INR') {
    if (s.length <= 3) return '₹$s';
    final head = s.substring(0, s.length - 3).replaceAllMapped(RegExp(r'\B(?=(\d{2})+(?!\d))'), (_) => ',');
    return '₹$head,${s.substring(s.length - 3)}';
  }
  return '$currency ${s.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
}

/// "one", "two"… up to nine, then figures: "five of you".
String countWord(int n) => n > 0 && n < 10 ? const ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] : '$n';

const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const _weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/// "23 to 28 January", "30 January to 3 February", "24 January" for one day.
String spanWords(String from, String to) {
  final a = DateTime.tryParse(from), b = DateTime.tryParse(to);
  if (a == null || b == null) return '';
  if (a == b) return '${a.day} ${_months[a.month - 1]}';
  return a.month == b.month && a.year == b.year ? '${a.day} to ${b.day} ${_months[b.month - 1]}' : '${a.day} ${_months[a.month - 1]} to ${b.day} ${_months[b.month - 1]}';
}

/// "Sat 23" ([long]: "Saturday 23 January").
String dayWords(String ymd, {bool long = false}) {
  final d = DateTime.tryParse(ymd);
  if (d == null) return '';
  return long ? '${_weekdays[d.weekday - 1]} ${d.day} ${_months[d.month - 1]}' : '${_weekdays[d.weekday - 1].substring(0, 3)} ${d.day}';
}

/// "2 h 45 min", "45 min".
String spell(int minutes) {
  final h = minutes ~/ 60, m = minutes % 60;
  return h == 0 ? '$m min' : (m == 0 ? '$h h' : '$h h $m min');
}
