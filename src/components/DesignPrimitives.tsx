import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Pattern,
  Line,
  Rect,
  Path,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import { COLORS } from '../theme/colors';

interface ProgressRingProps {
  size?: number;
  strokeWidth?: number;
  progress: number; // 0..1
  trackColor?: string;
  progressColor?: string;
  children?: React.ReactNode;
}

export function ProgressRing({
  size = 92,
  strokeWidth = 9,
  progress,
  trackColor = 'rgba(255,255,255,0.45)',
  progressColor = '#FFFFFF',
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={progressColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      </View>
    </View>
  );
}

export interface HatchedBarDatum {
  key: string;
  label: string;
  value: number; // raw count or value
  topLabel?: string; // e.g. "44%" or "18"
  isHighlighted?: boolean;
  highlightBadge?: string; // optional dark pill above highlighted bar
  segments?: Array<{ fraction: number; color: string }>; // optional stacked segments inside bar
}

interface HatchedBarChartProps {
  data: HatchedBarDatum[];
  maxValue?: number;
  height?: number;
  barWidth?: number;
  fillColor?: string;
  patternId?: string;
}

export function HatchedBarChart({
  data,
  maxValue,
  height = 112,
  barWidth = 26,
  fillColor = COLORS.accent,
  patternId = 'smHatch',
}: HatchedBarChartProps) {
  const safeMax = Math.max(1, maxValue ?? Math.max(...data.map((d) => d.value), 1));

  return (
    <View style={styles.chartRow}>
      {data.map((item) => {
        const pct = Math.max(item.value > 0 ? 0.1 : 0.04, Math.min(1, item.value / safeMax));
        const fillHeight = Math.round(height * pct);
        const rx = Math.min(10, barWidth / 2);

        return (
          <View key={item.key} style={styles.barCol}>
            {item.highlightBadge ? (
              <View style={styles.highlightBadge}>
                <Text style={styles.highlightBadgeText}>{item.highlightBadge}</Text>
              </View>
            ) : (
              <Text
                style={[styles.barValue, item.isHighlighted && styles.barValueActive]}
                numberOfLines={1}
              >
                {item.topLabel ?? String(item.value)}
              </Text>
            )}

            <View style={{ width: barWidth, height }}>
              <Svg width={barWidth} height={height}>
                <Defs>
                  <Pattern
                    id={`${patternId}_${item.key}`}
                    width="6"
                    height="6"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <Rect width="6" height="6" fill="#F0F2EC" />
                    <Line x1="0" y1="0" x2="0" y2="6" stroke="#DFE2D9" strokeWidth="2.5" />
                  </Pattern>
                </Defs>

                <Rect
                  x="0"
                  y="0"
                  width={barWidth}
                  height={height}
                  rx={rx}
                  fill={`url(#${patternId}_${item.key})`}
                />

                {item.segments && item.segments.length > 0 ? (
                  (() => {
                    let cursorBottom = height;
                    return item.segments.map((seg, idx) => {
                      const segH = Math.max(4, Math.round(fillHeight * seg.fraction));
                      const y = Math.max(0, cursorBottom - segH);
                      cursorBottom = y - 2;
                      return (
                        <Rect
                          key={idx}
                          x="0"
                          y={y}
                          width={barWidth}
                          height={segH}
                          rx={Math.min(6, barWidth / 2)}
                          fill={seg.color}
                        />
                      );
                    });
                  })()
                ) : (
                  <Rect
                    x="0"
                    y={height - fillHeight}
                    width={barWidth}
                    height={fillHeight}
                    rx={rx}
                    fill={item.isHighlighted ? COLORS.accentBright : fillColor}
                  />
                )}
              </Svg>
            </View>

            <Text style={[styles.barDay, item.isHighlighted && styles.barDayActive]}>
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

interface HatchedProgressBarProps {
  progress: number; // 0..1
  height?: number;
}

export function HatchedProgressBar({ progress, height = 12 }: HatchedProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <View style={[styles.hTrack, { height, borderRadius: height / 2 }]}>
      <View
        style={[
          styles.hFillWrap,
          { width: `${Math.max(clamped > 0 ? 6 : 0, Math.round(clamped * 100))}%`, height },
        ]}
      >
        <Svg width="100%" height={height}>
          <Defs>
            <Pattern
              id="limeStripePattern"
              width="10"
              height="10"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Rect width="10" height="10" fill={COLORS.accent} />
              <Line x1="0" y1="0" x2="0" y2="10" stroke="#D3F08E" strokeWidth="4" />
            </Pattern>
          </Defs>
          <Rect x="0" y="0" width="100%" height={height} fill="url(#limeStripePattern)" />
        </Svg>
      </View>
    </View>
  );
}

export function MiniSparkline({
  values,
  width = 84,
  height = 30,
  color = COLORS.lavender,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  const pts = values.length >= 2 ? values : [2, 5, 3, 7, 6, 8];
  const max = Math.max(...pts, 1);
  const min = Math.min(...pts, 0);
  const span = Math.max(1, max - min);

  const coords = pts.map((v, i) => ({
    x: (i / (pts.length - 1)) * width,
    y: height - 4 - ((v - min) / span) * (height - 8),
  }));

  const linePath = coords.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = coords[i - 1];
    const midX = (prev.x + p.x) / 2;
    return `${acc} C ${midX} ${prev.y}, ${midX} ${p.y}, ${p.x} ${p.y}`;
  }, '');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.35" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={areaPath} fill="url(#sparkGrad)" />
      <Path d={linePath} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  barValue: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  barValueActive: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  highlightBadge: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 2,
  },
  highlightBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  barDay: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  barDayActive: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  hTrack: {
    width: '100%',
    backgroundColor: '#EEF0EA',
    overflow: 'hidden',
  },
  hFillWrap: {
    overflow: 'hidden',
    borderRadius: 99,
  },
});
