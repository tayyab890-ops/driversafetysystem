import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline, Rect } from 'react-native-svg';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export interface ChartDatum {
  label: string;
  value: number;
}

interface SimpleTrendChartProps {
  title: string;
  data: ChartDatum[];
  variant?: 'line' | 'bar';
  maxValue?: number;
  unit?: string;
}

export function SimpleTrendChart({
  title,
  data,
  variant = 'line',
  maxValue,
  unit = '',
}: SimpleTrendChartProps) {
  const { palette } = useCalmTheme();

  if (data.length === 0) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
        <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
          No recorded data for this period yet.
        </Text>
      </View>
    );
  }

  const width = 320;
  const height = 140;
  const padX = 16;
  const padY = 16;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const computedMax = maxValue ?? Math.max(10, ...data.map((d) => d.value));
  const safeMax = computedMax <= 0 ? 10 : computedMax;

  // Thin X-axis labels cleanly so mobile never overlaps
  const step = Math.max(1, Math.ceil(data.length / 6));

  const points = data.map((d, i) => {
    const x = data.length === 1 ? padX + plotW / 2 : padX + (i / (data.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(safeMax, d.value)) / safeMax) * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const latest = data[data.length - 1];

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
        <Text style={[styles.latest, { color: palette.accentPrimary }]}>
          {latest.value}
          {unit}
        </Text>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={padX}
          y1={padY + plotH}
          x2={padX + plotW}
          y2={padY + plotH}
          stroke={palette.borderHairline}
          strokeWidth={1}
        />
        <Line
          x1={padX}
          y1={padY + plotH / 2}
          x2={padX + plotW}
          y2={padY + plotH / 2}
          stroke={palette.borderHairline}
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        {variant === 'line' ? (
          <Polyline
            fill="none"
            stroke={palette.accentPrimary}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points.join(' ')}
          />
        ) : (
          data.map((d, idx) => {
            const slotW = plotW / data.length;
            const barW = Math.max(8, slotW * 0.56);
            const barH = (Math.max(0, Math.min(safeMax, d.value)) / safeMax) * plotH;
            const x = padX + idx * slotW + (slotW - barW) / 2;
            const y = padY + plotH - barH;
            return (
              <Rect
                key={`${d.label}-${idx}`}
                x={x}
                y={y}
                width={barW}
                height={Math.max(2, barH)}
                rx={4}
                fill={palette.accentPrimary}
              />
            );
          })
        )}
      </Svg>

      <View style={styles.labelsRow}>
        {data.map((d, i) => (
          <Text
            key={`${d.label}-${i}`}
            style={[styles.axisLabel, { color: palette.textSecondary }]}
            numberOfLines={1}
          >
            {i % step === 0 || i === data.length - 1 ? d.label : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
  latest: {
    fontSize: Typography.bodySm,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  axisLabel: {
    fontSize: Typography.caption,
    fontVariant: ['tabular-nums'],
  },
  emptyWrap: {
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
  },
  emptyText: {
    fontSize: Typography.bodySm,
  },
});
