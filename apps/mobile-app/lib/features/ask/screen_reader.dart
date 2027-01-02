import 'package:flutter/material.dart';

import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../trip/tabs/tab_kit.dart' show FieldLabel;
import 'private.dart';

final _secret = RegExp(r'password|passcode|secret|token|\bkey\b|pnr|confirmation|booking number|card number', caseSensitive: false);

/// What the person sees on [page] right now, saved or not: the words in view, what is chosen, and
/// what has been typed. Read at the moment of asking.
Json readScreen(BuildContext page, {required String name, int? day, String? placeId, String? stopId, bool closed = false}) {
  final at = <String, dynamic>{'page': name, 'day': ?day, 'placeId': ?placeId, 'stopId': ?stopId};
  if (closed || !page.mounted) return {...at, 'showing': <String>[], 'typed': <Json>[], 'text': ''};
  final view = Offset.zero & MediaQuery.sizeOf(page);
  final words = <String>[], showing = <String>[], typed = <Json>[];
  var size = 0;

  bool inView(Element e) {
    final box = e.findRenderObject();
    if (box is! RenderBox || !box.attached || !box.hasSize || box.size.isEmpty) return false;
    return (box.localToGlobal(Offset.zero) & box.size).overlaps(view);
  }

  void walk(Element e, [String? label]) {
    final w = e.widget;
    if (w is FieldLabel) label = w.text;
    if (w is AskPrivate || (w is Offstage && w.offstage) || size > 6000) return;
    if (w is TextField) {
      final name = label ?? w.decoration?.labelText ?? w.decoration?.hintText ?? 'A box';
      final value = w.controller?.text.trim() ?? '';
      if (!w.obscureText && value.isNotEmpty && !_secret.hasMatch(name) && typed.length < 30 && inView(e)) {
        typed.add({'label': _cut(name, 120), 'value': _cut(value, 600)});
      }
      return;
    }
    if (w is TChip && w.selected && showing.length < 20 && inView(e)) showing.add(_cut(w.label ?? w.text, 160));
    if (w is RichText) {
      final text = w.text.toPlainText(includeSemanticsLabels: false).replaceAll('\uFFFC', '').replaceAll(RegExp(r'\s+'), ' ').trim();
      if (text.isNotEmpty && inView(e)) {
        words.add(text);
        size += text.length + 1;
      }
      return;
    }
    e.visitChildElements((child) => walk(child, label));
  }

  (page as Element).visitChildElements(walk);
  return {...at, 'showing': showing, 'typed': typed, 'text': _cut(words.join('\n'), 6000)};
}

String _cut(String s, int max) => s.length <= max ? s : s.substring(0, max);
