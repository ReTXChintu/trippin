import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../data/plan_service.dart';
import '../../shared/widgets.dart';
import '../ask/ask_sheet.dart';
import 'kit/place_kit.dart';
import 'more_sheet.dart';
import 'plan/plan_hands.dart';
import 'plan/plan_tab.dart';
import 'tabs/booked_tab.dart';
import 'tabs/crew_tab.dart';
import 'tabs/pack_tab.dart';
import 'tabs/places_tab.dart';

/// The trip page's tabs, in the bar's order.
enum TripTab {
  plan('Plan', TIcons.route),
  places('Places', TIcons.pin),
  booked('Booked', TIcons.ticket),
  crew('Crew', TIcons.crew),
  pack('Pack', TIcons.bag);

  const TripTab(this.label, this.icon);
  final String label;
  final TIconData icon;

  static TripTab? of(String? name) => values.where((t) => t.name == name).firstOrNull;
}

/// One trip: its plan, its places, what's booked, who's coming and what to pack.
class TripScreen extends ConsumerStatefulWidget {
  const TripScreen({super.key, required this.tripId, this.tab, this.day});
  final String tripId;

  /// What to open first (from a link or a notification). Without one, a trip with nothing planned
  /// starts at choosing places, and any other at its plan.
  final TripTab? tab;
  final int? day;

  @override
  ConsumerState<TripScreen> createState() => _TripScreenState();
}

class _TripScreenState extends ConsumerState<TripScreen> {
  late var _opened = widget.tab;
  late var _day = widget.day;

  /// Where Back ends up before it leaves the trip.
  var _home = TripTab.plan;

  @override
  void initState() {
    super.initState();
    // The phone's copy is on screen at once; a newer one replaces it when there is one.
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh(quiet: true));
  }

  @override
  void didUpdateWidget(TripScreen old) {
    super.didUpdateWidget(old);
    if (old.tab != widget.tab || old.day != widget.day || old.tripId != widget.tripId) {
      _opened = widget.tab;
      _day = widget.day;
    }
  }

  Future<void> _refresh({bool quiet = false}) async {
    try {
      await ref.read(bundleProvider(widget.tripId).future);
      await ref.read(planServiceProvider).refresh(widget.tripId);
    } catch (e) {
      if (!quiet && mounted) showToast(context, '$e');
    }
  }

  Future<void> _save() async {
    try {
      await ref.read(tripServiceProvider).save(widget.tripId);
      if (mounted) showToast(context, 'Saved. This trip now works with no signal');
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
  }

  TripTab get _tab => _opened ?? TripTab.plan;

  void _open(TripTab tab, {int? day}) => setState(() {
        _opened = tab;
        _day = day;
      });

  void _leave() => context.canPop() ? context.pop() : context.go('/');

  @override
  Widget build(BuildContext context) {
    final now = ref.watch(bundleProvider(widget.tripId));
    final trip = now.valueOrNull;
    if (_opened == null && trip != null) {
      final edits = trip.roleOf(ref.watch(sessionProvider).user?['id'] as String?) != 'viewer';
      _opened = trip.days.isEmpty && edits && _day == null ? TripTab.places : TripTab.plan;
      _home = _opened!;
    }
    final inside = _tab != _home || _day != null;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: overlayStyle(context.ds),
      // Back goes out the way you came in: the day, then the whole plan, then the trip.
      child: PopScope(
        canPop: !inside && context.canPop(),
        onPopInvokedWithResult: (popped, _) {
          if (popped) return;
          inside ? _open(_home) : _leave();
        },
        child: Scaffold(
          body: SafeArea(
            bottom: false,
            child: trip == null
                ? Column(children: [
                    _Header(title: 'Trip', onBack: _leave),
                    Expanded(
                      child: now.hasError
                          ? Center(
                              child: SingleChildScrollView(
                                child: EmptyState(
                                  mark: TIcons.wifioff,
                                  title: 'Can’t open this trip',
                                  text: '${now.error}\n\nTrips you save open with no signal.',
                                  action: TButton('Try again', onTap: () => ref.invalidate(bundleProvider(widget.tripId))),
                                ),
                              ),
                            )
                          : const Center(child: CircularProgressIndicator()),
                    ),
                  ])
                : _page(trip),
          ),
          // The plan has nothing to type in, and a sheet over the page makes its own room for the keyboard.
          resizeToAvoidBottomInset: _tab != TripTab.plan && (ModalRoute.of(context)?.isCurrent ?? true),
          floatingActionButton: trip == null || MediaQuery.viewInsetsOf(context).bottom > 0
              ? null
              : AskButton(from: () => AskFrom(this.context, name: 'The trip, ${_tab.label.toLowerCase()}${_day == null ? '' : ', Day $_day'}', tripId: trip.id, tab: _tab.name, day: _tab == TripTab.plan ? _day : null)),
          bottomNavigationBar: trip == null
              ? null
              : BottomBar(
                  index: _tab.index,
                  tabs: [for (final t in TripTab.values) BottomTab(t.label, t.icon)],
                  // Plan again, while on a day, goes back to the whole trip.
                  onTap: (i) => _open(TripTab.values[i]),
                ),
        ),
      ),
    );
  }

  Widget _page(TripBundle trip) {
    final edits = trip.roleOf(ref.watch(sessionProvider).user?['id'] as String?) != 'viewer';
    final people = trip.people.length;
    final undo = trip.undoLabel;
    final busy = ref.watch(planBusyProvider).contains(trip.id);
    return Column(children: [
      _Header(
        title: trip.title,
        subtitle: [spanWords(trip.startDate, trip.endDate), if (people > 1) '${countWord(people)} of you'].join(', '),
        onBack: _leave,
        actions: [
          if (undo != null && edits && _tab == TripTab.plan) Entrance(child: TIconButton(TIcons.undo, label: 'Undo: $undo', fg: context.ds.link, onTap: busy ? null : PlanHands(context, trip.id).undo)),
          TIconButton(TIcons.more, label: 'Share and trip options', onTap: () => showMoreSheet(context, tripId: trip.id, canEdit: edits, onSave: _save, onCrew: () => _open(TripTab.crew), onAsk: () => showAsk(AskFrom(context, name: 'The trip, ${_tab.label.toLowerCase()}', tripId: trip.id, tab: _tab.name, day: _tab == TripTab.plan ? _day : null)))),
        ],
      ),
      Expanded(
        child: switch (_tab) {
          TripTab.plan => PlanTab(
              trip: trip,
              day: _day,
              canEdit: edits,
              onDay: (d) => setState(() => _day = d),
              onPlaces: () => _open(TripTab.places),
              onBooked: () => _open(TripTab.booked),
              onSave: _save,
              onRefresh: _refresh,
            ),
          TripTab.places => PlacesTab(trip: trip, canEdit: edits, onPlanned: () => _open(TripTab.plan)),
          TripTab.booked => BookedTab(trip: trip, canEdit: edits),
          TripTab.crew => CrewTab(trip: trip, canEdit: edits),
          TripTab.pack => PackTab(trip: trip, canEdit: edits),
        },
      ),
    ]);
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.title, this.subtitle, required this.onBack, this.actions = const []});
  final String title;
  final String? subtitle;
  final VoidCallback onBack;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 6, 8, 4),
        child: Row(children: [
          TIconButton(TIcons.back, label: 'All trips', onTap: onBack),
          const SizedBox(width: 2),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Semantics(header: true, child: Text(title, maxLines: MediaQuery.textScalerOf(context).scale(1) > 1.2 ? 2 : 1, overflow: TextOverflow.ellipsis, style: context.head(19))),
              if (subtitle != null) Text(subtitle!, maxLines: MediaQuery.textScalerOf(context).scale(1) > 1.2 ? 2 : 1, overflow: TextOverflow.ellipsis, style: context.sub.copyWith(fontSize: 12)),
            ]),
          ),
          ...actions,
        ]),
      );
}
