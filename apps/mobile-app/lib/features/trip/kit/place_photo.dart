import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api_client.dart';
import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/offline_store.dart';
import '../../../shared/icons.dart';
import '../../../shared/motion.dart';
import 'place_kit.dart';

/// A place's picture from Trippin's server, kept on the phone once seen, so it's there with no signal.
/// While it loads, or when there isn't one, the place's icon stands on a soft tile.
class PlacePhoto extends ConsumerWidget {
  const PlacePhoto({super.key, required this.tripId, required this.photoName, this.group = PlaceGroup.other, this.icon, this.iconSize = 22, this.label});
  final String tripId;
  final String? photoName;
  final PlaceGroup group;

  /// Instead of the group's icon.
  final TIconData? icon;
  final double iconSize;

  /// Read out when the picture says something the words beside it don't.
  final String? label;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tile = ColoredBox(color: context.ds.soft, child: Center(child: TIcon(icon ?? group.icon, size: iconSize, color: context.ds.link)));
    if (photoName == null) return SizedBox.expand(child: tile);
    return LayoutBuilder(builder: (context, box) {
      final wide = box.maxWidth.isFinite ? box.maxWidth : 400.0;
      return Image(
        image: ResizeImage.resizeIfNeeded(
          (wide * MediaQuery.devicePixelRatioOf(context) * 1.4).round(),
          null,
          TripPhoto(photoName!, tripId, ref.read(apiProvider), ref.read(storeProvider)),
        ),
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        gaplessPlayback: true,
        semanticLabel: label,
        excludeFromSemantics: label == null,
        errorBuilder: (_, _, _) => tile,
        frameBuilder: (context, child, frame, sync) => Stack(fit: StackFit.expand, children: [
          if (frame == null) tile,
          AnimatedOpacity(opacity: frame == null ? 0 : 1, duration: sync ? Duration.zero : motion(context, Ds.durSlow), child: child),
        ]),
      );
    });
  }
}

/// The picture itself: from the phone when it has been seen before, else from the server (which asks
/// Google once and keeps its own copy).
class TripPhoto extends ImageProvider<TripPhoto> {
  const TripPhoto(this.name, this.tripId, this.api, this.store);
  final String name, tripId;
  final ApiClient api;
  final OfflineStore store;

  @override
  Future<TripPhoto> obtainKey(ImageConfiguration configuration) => SynchronousFuture(this);

  @override
  ImageStreamCompleter loadImage(TripPhoto key, ImageDecoderCallback decode) => OneFrameImageStreamCompleter(_load(decode));

  Future<ImageInfo> _load(ImageDecoderCallback decode) async {
    Uint8List? bytes;
    try {
      bytes = await store.photo(name);
    } catch (_) {
      // No storage: straight to the server.
    }
    if (bytes == null) {
      bytes = await api.bytes('/places/photo', query: {'name': name, 'maxHeightPx': 640, 'tripId': tripId});
      if (bytes == null) throw const PhotoMissing();
      store.keepPhoto(name, bytes).catchError((_) {});
    }
    final codec = await decode(await ui.ImmutableBuffer.fromUint8List(bytes));
    return ImageInfo(image: (await codec.getNextFrame()).image);
  }

  @override
  bool operator ==(Object other) => other is TripPhoto && other.name == name;

  @override
  int get hashCode => name.hashCode;
}

/// Nothing to show; the tile stands in.
class PhotoMissing implements Exception {
  const PhotoMissing();
}
