import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { Platform } from '../types/scrollmeter';
import { COLORS } from '../theme/colors';

export function ScrollMeterLogo({ size = 28 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: '#18241a',
        borderWidth: 1,
        borderColor: '#2d4430',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
        <Path
          d="M2 12C4.5 7 8 5 12 5C16 5 19.5 7 22 12C19.5 17 16 19 12 19C8 19 4.5 17 2 12Z"
          stroke={COLORS.accent}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="12" cy="12" r="3" fill={COLORS.accent} />
      </Svg>
    </View>
  );
}

export function PlatformIcon({ platform, size = 20 }: { platform: Platform; size?: number }) {
  const bgMap: Record<Platform, string> = {
    youtube: '#dc2626',
    instagram: '#d946ef',
    tiktok: '#0f172a',
    facebook: '#2563eb',
  };

  const labelMap: Record<Platform, string> = {
    youtube: '▶',
    instagram: 'IG',
    tiktok: '♪',
    facebook: 'f',
  };

  return (
    <View
      style={[
        styles.iconWrap,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: bgMap[platform],
          borderWidth: platform === 'tiktok' ? 1 : 0,
          borderColor: platform === 'tiktok' ? '#25f4ee' : 'transparent',
        },
      ]}
    >
      <Text style={[styles.iconText, { fontSize: size * 0.5 }]}>{labelMap[platform]}</Text>
    </View>
  );
}

export function getPlatformLabel(platform: Platform): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'instagram':
      return 'Instagram';
    case 'tiktok':
      return 'TikTok';
    case 'facebook':
      return 'Facebook';
  }
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    color: '#ffffff',
    fontWeight: '800',
  },
});
