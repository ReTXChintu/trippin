import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import '../plan/timeline.dart';
import '../plan/trip_map.dart';

/// A card in a list of choices: a photo or a mark, words, and a small tag.
class ChoiceCard extends StatelessWidget {
  const ChoiceCard({super.key, required this.title, this.subtitle, this.lead, this.tag, required this.onTap, this.busy = false});
  final String title;
  final String? subtitle;
  final Widget? lead, tag;
  final VoidCallback? onTap;

  /// This one was chosen and is being saved.
  final bool busy;

  @override
  Widget build(BuildContext context) => TCard(
        onTap: onTap,
        padding: const EdgeInsets.all(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: Ds.touch),
          child: Row(children: [
            if (lead != null) ...[lead!, const SizedBox(width: 12)],
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(title, style: context.strong),
                if (subtitle != null && subtitle!.isNotEmpty) Text(subtitle!, style: context.sub),
              ]),
            ),
            if (busy) ...[const SizedBox(width: 10), SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: context.ds.link))] else if (tag != null) ...[const SizedBox(width: 10), tag!],
          ]),
        ),
      );
}

/// A place's photo as the start of a row.
class RowPhoto extends StatelessWidget {
  const RowPhoto({super.key, required this.tripId, required this.photoName, required this.group, this.icon});
  final String tripId;
  final String? photoName;
  final PlaceGroup group;
  final TIconData? icon;

  @override
  Widget build(BuildContext context) =>
      ClipRRect(borderRadius: BorderRadius.circular(13), child: SizedBox.square(dimension: 58, child: PlacePhoto(tripId: tripId, photoName: photoName, group: group, icon: icon)));
}

Tag fitTag(FitVerdict v) => Tag(v.label, tone: switch (v) { FitVerdict.yes => TagTone.good, FitVerdict.tight => TagTone.warn, FitVerdict.no => TagTone.bad });

/// The days a place could go on, best first.
class FitList extends StatelessWidget {
  const FitList({super.key, required this.trip, required this.fits, required this.onPick, this.saving});
  final TripBundle trip;
  final List<DayFit> fits;
  final ValueChanged<DayFit>? onPick;
  final int? saving;

  @override
  Widget build(BuildContext context) => Column(children: [
        for (final (i, f) in fits.indexed) ...[
          if (i > 0) const SizedBox(height: 10),
          ChoiceCard(
            lead: DayDisc(f.dayNumber, size: 38),
            title: [dayWords(f.date), if (trip.dayNumber(f.dayNumber) case final d?) dayWhere(trip, d)].join(', '),
            subtitle: f.line,
            tag: fitTag(f.verdict),
            busy: saving == f.dayNumber,
            onTap: onPick == null || saving != null ? null : () => onPick!(f),
          ),
        ],
      ]);
}

/// Something is being worked out, or couldn't be.
class SheetWait extends StatelessWidget {
  const SheetWait(this.text, {super.key, this.error, this.retry});
  final String text;
  final Object? error;
  final VoidCallback? retry;

  @override
  Widget build(BuildContext context) => TCard(
        child: Row(children: [
          if (error == null) ...[
            Bob(times: 12, child: TIcon(TIcons.cab, color: context.ds.link)),
            const SizedBox(width: 12),
            Expanded(child: Text(text, style: context.strong)),
          ] else ...[
            Expanded(child: Text('$error', style: context.sub)),
            if (retry != null) TLink('Try again', onTap: retry),
          ],
        ]),
      );
}

/// A labelled box you type in.
class SheetField extends StatelessWidget {
  const SheetField({super.key, required this.label, required this.controller, this.hint, this.lines = 1, this.focus, this.onSubmitted, this.keyboard, this.action});
  final String label;
  final TextEditingController controller;
  final String? hint;
  final int lines;
  final FocusNode? focus;
  final ValueChanged<String>? onSubmitted;
  final TextInputType? keyboard;
  final TextInputAction? action;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        ExcludeSemantics(child: Text(label, style: context.strong.copyWith(fontSize: 13))),
        const SizedBox(height: 6),
        Semantics(
          label: label,
          child: TextField(
            controller: controller,
            focusNode: focus,
            minLines: lines,
            maxLines: lines == 1 ? 1 : 6,
            onSubmitted: onSubmitted,
            keyboardType: keyboard,
            textInputAction: action,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(hintText: hint),
          ),
        ),
      ]);
}
