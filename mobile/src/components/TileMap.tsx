import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Text } from './AppText';
import { alertStatusMeta } from '../lib/alertStatus';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILES_CONFIGURED, tileUrlFor } from '../lib/config';
import { tapFeedback } from '../lib/haptics';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { AlertStatus } from '../types';

const TILE_HEADERS = { 'User-Agent': 'LuwasCapstone/1.0 (contact: adriannepadullon5@gmail.com)' };

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  tone?: 'red' | 'amber' | 'green' | 'navy' | 'blue';
  /** Status drives the pin icon and shape so colour is not the only cue. */
  status?: AlertStatus;
  selected?: boolean;
}

interface Props {
  lat: number;
  lng: number;
  markers?: MapMarker[];
  height?: number;
  zoom?: number;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  onMarkerPress?: (id: string) => void;
  showAttribution?: boolean;
}

const TILE_SIZE = 256;
const MAX_ZOOM = TILE_MAX_ZOOM;
const NO_FAILED_TILES: Record<string, true> = {};

const createMarkerColors = ({ colors }: Theme): Record<NonNullable<MapMarker['tone']>, string> =>
  ({
  red: colors.red,
  amber: colors.amber,
  green: colors.green,
  navy: colors.navy,
  blue: colors.blue,
});

function project(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sin = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function TileMap({
  lat,
  lng,
  markers = [],
  height = 220,
  zoom = 17,
  interactive = false,
  style,
  onMarkerPress,
  showAttribution = true,
}: Props) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const markerColors = useMemo(() => createMarkerColors(theme), [theme]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoomOverride, setZoomOverride] = useState<number | null>(null);
  const [tileFailures, setTileFailures] = useState<{
    scope: string;
    keys: Record<string, true>;
  }>({ scope: '', keys: {} });
  const z = Math.max(1, Math.min(MAX_ZOOM, Math.round(zoomOverride ?? zoom)));
  const canZoomIn = z < MAX_ZOOM;
  const canZoomOut = z > 1;
  const tileScope = `${z}:${size.width}x${size.height}`;
  const failedTiles =
    tileFailures.scope === tileScope ? tileFailures.keys : NO_FAILED_TILES;

  const changeZoom = (delta: number) => {
    if ((delta > 0 && !canZoomIn) || (delta < 0 && !canZoomOut)) return;
    tapFeedback();
    setZoomOverride(Math.max(1, Math.min(MAX_ZOOM, z + delta)));
  };

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height: measuredHeight } = event.nativeEvent.layout;
    setSize({ width, height: measuredHeight });
  };

  const { tiles, topLeft, center } = useMemo(() => {
    const centerPoint = project(lat, lng, z);
    const topLeftPoint = {
      x: centerPoint.x - size.width / 2,
      y: centerPoint.y - size.height / 2,
    };
    const list: { key: string; x: number; y: number; left: number; top: number }[] = [];
    if (size.width > 0 && size.height > 0) {
      const maxTile = 2 ** z;
      const startX = Math.floor(topLeftPoint.x / TILE_SIZE);
      const endX = Math.floor((topLeftPoint.x + size.width) / TILE_SIZE);
      const startY = Math.floor(topLeftPoint.y / TILE_SIZE);
      const endY = Math.floor((topLeftPoint.y + size.height) / TILE_SIZE);
      for (let x = startX; x <= endX; x += 1) {
        for (let y = startY; y <= endY; y += 1) {
          if (y < 0 || y >= maxTile) continue;
          const wrappedX = ((x % maxTile) + maxTile) % maxTile;
          list.push({
            key: `${z}/${wrappedX}/${y}`,
            x: wrappedX,
            y,
            left: x * TILE_SIZE - topLeftPoint.x,
            top: y * TILE_SIZE - topLeftPoint.y,
          });
        }
      }
    }
    return { tiles: list, topLeft: topLeftPoint, center: centerPoint };
  }, [lat, lng, size.width, size.height, z]);

  const markerPositions = markers.map((marker) => {
    const point = project(marker.lat, marker.lng, z);
    return {
      marker,
      left: point.x - topLeft.x,
      top: point.y - topLeft.y,
    };
  });

  const allTilesFailed =
    tiles.length > 0 && tiles.every((tile) => Boolean(failedTiles[tile.key]));
  const showTileFallback = !TILES_CONFIGURED || allTilesFailed;

  return (
    <View style={[styles.container, { height }, style]} onLayout={onLayout}>
      <View style={styles.mapBackground} />
      {!showTileFallback
        ? tiles.map((tile) => {
            const uri = tileUrlFor(z, tile.x, tile.y);
            if (!uri) return null;
            return (
              <Image
                key={tile.key}
                source={{ uri, headers: TILE_HEADERS }}
                style={[styles.tile, { left: tile.left, top: tile.top }]}
                fadeDuration={0}
                accessibilityIgnoresInvertColors
                onError={() =>
                  setTileFailures((current) => {
                    const keys = current.scope === tileScope ? current.keys : {};
                    if (keys[tile.key]) return current;
                    return { scope: tileScope, keys: { ...keys, [tile.key]: true } };
                  })
                }
              />
            );
          })
        : null}

      {/* Night mode: dim the bright street tiles so the map does not glare. */}
      {theme.isDark && !showTileFallback ? (
        <View pointerEvents="none" style={styles.nightTint} />
      ) : null}

      {showTileFallback ? (
        <View pointerEvents="none" style={styles.tileFallback}>
          <Ionicons name="map-outline" size={20} color={colors.brandText} />
          <View style={styles.tileFallbackText}>
            <Text style={styles.tileFallbackTitle}>Map tiles unavailable</Text>
            <Text style={styles.tileFallbackCoords} numberOfLines={1}>
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </Text>
          </View>
        </View>
      ) : null}

      {markerPositions.map(({ marker, left, top }) => {
        const status = marker.status ? alertStatusMeta(marker.status) : null;
        const color = markerColors[marker.tone ?? status?.tone ?? 'red'];
        const markerShape =
          status?.shape === 'square'
            ? styles.markerDotSquare
            : status?.shape === 'check'
              ? styles.markerDotCheck
              : styles.markerDotRing;
        return (
          <React.Fragment key={marker.id}>
            {marker.label ? (
              <View
                pointerEvents="none"
                style={[styles.markerLabelWrap, { left: left - 70, top: top - 40 }]}
              >
                <Text style={styles.markerLabel} numberOfLines={1}>
                  {marker.label}
                </Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                status
                  ? `${status.label}: ${marker.label ?? 'alert location'}`
                  : marker.label ?? 'Alert location'
              }
              onPress={onMarkerPress ? () => onMarkerPress(marker.id) : undefined}
              hitSlop={12}
              style={({ pressed }) => [
                styles.markerHit,
                { left: left - 18, top: top - 18 },
                pressed && { opacity: 0.7 },
              ]}
            >
              {marker.selected ? (
                <View style={[styles.markerRing, { borderColor: color }]} />
              ) : null}
              <View
                style={[
                  styles.markerDot,
                  { backgroundColor: color },
                  marker.selected && styles.markerDotSelected,
                  markerShape,
                ]}
              >
                {status ? (
                  <Ionicons name={status.icon} size={13} color={colors.white} />
                ) : (
                  <View style={styles.markerCenter} />
                )}
              </View>
            </Pressable>
          </React.Fragment>
        );
      })}

      {size.width === 0 ? (
        <View style={styles.loadingOverlay} />
      ) : (
        <View
          pointerEvents="none"
          style={[
            styles.crosshair,
            { left: center.x - topLeft.x - 1, top: center.y - topLeft.y - 1 },
          ]}
        />
      )}

      {interactive ? (
        <View style={styles.zoomControls}>
          <Pressable
            onPress={() => changeZoom(1)}
            disabled={!canZoomIn}
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            accessibilityState={{ disabled: !canZoomIn }}
            style={({ pressed }) => [
              styles.zoomButton,
              pressed && canZoomIn && styles.zoomPressed,
            ]}
          >
            <Ionicons name="add" size={22} color={canZoomIn ? colors.brandText : colors.lineStrong} />
          </Pressable>
          <View style={styles.zoomDivider} />
          <Pressable
            onPress={() => changeZoom(-1)}
            disabled={!canZoomOut}
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            accessibilityState={{ disabled: !canZoomOut }}
            style={({ pressed }) => [
              styles.zoomButton,
              pressed && canZoomOut && styles.zoomPressed,
            ]}
          >
            <Ionicons
              name="remove"
              size={22}
              color={canZoomOut ? colors.brandText : colors.lineStrong}
            />
          </Pressable>
          <Text style={styles.zoomLevel}>Zoom {z}</Text>
        </View>
      ) : null}

      {showAttribution && !showTileFallback ? (
        <View style={styles.attribution}>
          <Text style={styles.attributionText}>{TILE_ATTRIBUTION}</Text>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.mapBg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  mapBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.mapBg,
  },
  tile: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  tileFallback: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.glass,
  },
  tileFallbackText: {
    flex: 1,
    gap: 1,
  },
  tileFallbackTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.ink,
  },
  tileFallbackCoords: {
    fontSize: 11,
    color: colors.muted,
  },
  markerHit: {
    position: 'absolute',
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerRing: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    opacity: 0.35,
  },
  markerDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  markerDotSelected: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  markerDotRing: {
    borderRadius: 11,
    borderWidth: 2,
  },
  markerDotSquare: {
    borderRadius: 5,
    borderWidth: 2,
  },
  markerDotCheck: {
    borderRadius: 11,
    borderWidth: 1,
  },
  markerCenter: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.white,
  },
  markerLabelWrap: {
    position: 'absolute',
    width: 140,
    alignItems: 'center',
  },
  markerLabel: {
    maxWidth: 140,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
    shadowColor: colors.black,
    shadowOpacity: 0.15,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.mapBg,
  },
  nightTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.mapNightTint,
  },
  crosshair: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.mapCrosshair,
  },
  zoomControls: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.glass,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    overflow: 'hidden',
    shadowColor: colors.black,
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  zoomButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomPressed: {
    backgroundColor: colors.navySoft,
  },
  zoomDivider: {
    height: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.line,
  },
  zoomLevel: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.muted,
    paddingBottom: 4,
  },
  attribution: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: colors.glass,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  attributionText: {
    fontSize: 9,
    color: colors.inkSoft,
  },
});
