import 'dart:ui';

final _cache = <String, Path>{};
final _tokens = RegExp(r'([MmLlHhVvCcSsAaZz])|(-?(?:\d+\.?\d*|\.\d+))');

/// Turns SVG path data into a [Path]: move, line, curve, arc and close, absolute and relative.
/// Parsed once per string.
Path svgPath(String data) => _cache.putIfAbsent(data, () => _parse(data));

Path _parse(String data) {
  final path = Path();
  final all = _tokens.allMatches(data).toList();
  var i = 0;
  var at = Offset.zero, start = Offset.zero;
  Offset? lastControl;
  var command = '';

  double n() => double.parse(all[i++][2]!);
  while (i < all.length) {
    final letter = all[i][1];
    if (letter != null) {
      command = letter;
      i++;
      if (letter == 'z' || letter == 'Z') {
        path.close();
        at = start;
        lastControl = null;
        continue;
      }
    }
    final from = command == command.toLowerCase() ? at : Offset.zero;
    Offset p() => from + Offset(n(), n());
    Offset? control;
    switch (command.toUpperCase()) {
      case 'M':
        at = start = p();
        path.moveTo(at.dx, at.dy);
        // More pairs after a move are lines.
        command = command == 'm' ? 'l' : 'L';
      case 'L':
        at = p();
        path.lineTo(at.dx, at.dy);
      case 'H':
        at = Offset(from.dx + n(), at.dy);
        path.lineTo(at.dx, at.dy);
      case 'V':
        at = Offset(at.dx, from.dy + n());
        path.lineTo(at.dx, at.dy);
      case 'C' || 'S':
        final a = command.toUpperCase() == 'C' ? p() : at * 2 - (lastControl ?? at);
        final b = p();
        at = p();
        path.cubicTo(a.dx, a.dy, b.dx, b.dy, at.dx, at.dy);
        control = b;
      case 'A':
        final radius = Radius.elliptical(n(), n());
        final turn = n(), large = n() == 1, sweep = n() == 1;
        at = p();
        path.arcToPoint(at, radius: radius, rotation: turn, largeArc: large, clockwise: sweep);
      default:
        throw FormatException('Unexpected path data', data);
    }
    lastControl = control;
  }
  return path;
}
