import React from 'react';
import { View, Image, ImageSourcePropType } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Platform } from '../types/scrollmeter';
import { COLORS } from '../theme/colors';

const PLATFORM_ICON_ASSETS: Record<Platform, ImageSourcePropType> = {
  youtube: require('../../assets/social/youtube.png'),
  instagram: require('../../assets/social/instagram.png'),
  tiktok: require('../../assets/social/tiktok.png'),
  facebook: require('../../assets/social/facebook.png'),
};

/**
 * ScrollMeter logo (3 lime rounded meter bars on charcoal tile)
 */
export function ScrollMeterLogo({ size = 28 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: COLORS.ink,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 24 24" fill="none">
        <Rect x="3" y="10" width="3.5" height="10" rx="1.75" fill={COLORS.accent} />
        <Rect x="9.5" y="4" width="3.5" height="16" rx="1.75" fill={COLORS.accent} />
        <Rect x="16" y="7" width="3.5" height="13" rx="1.75" fill={COLORS.accent} />
      </Svg>
    </View>
  );
}

export function PlatformIcon({ platform, size = 22 }: { platform: Platform; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Image
        source={PLATFORM_ICON_ASSETS[platform]}
        style={{
          width: size,
          height: size,
        }}
        resizeMode="contain"
      />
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
