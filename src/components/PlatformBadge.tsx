import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Platform } from '../types/scrollmeter';
import { COLORS } from '../theme/colors';

/**
 * Exact ScrollMeter browser extension logo (3 neon-lime rounded meter bars)
 */
export function ScrollMeterLogo({ size = 28 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        backgroundColor: '#131d15',
        borderWidth: 1,
        borderColor: '#263728',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 24 24" fill="none">
        <Rect x="3" y="10" width="3.5" height="10" rx="1.75" fill={COLORS.accent} />
        <Rect x="9.5" y="4" width="3.5" height="16" rx="1.75" fill={COLORS.accent} />
        <Rect x="16" y="7" width="3.5" height="13" rx="1.75" fill={COLORS.accent} />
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
