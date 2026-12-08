import type { CompressionPreset, MaxDimensionOption } from './types';

export interface PresetConfig {
  label: string;
  description: string;
  quality: number;
  maxDimension: MaxDimensionOption;
}

export const COMPRESSION_PRESETS: Record<Exclude<CompressionPreset, 'custom'>, PresetConfig> = {
  light: {
    label: 'Light',
    description: 'High fidelity with gentle file reduction',
    quality: 85,
    maxDimension: 2400,
  },
  balanced: {
    label: 'Balanced',
    description: 'Strong reduction while keeping crisp readability',
    quality: 70,
    maxDimension: 1800,
  },
  maximum: {
    label: 'Maximum',
    description: 'Smallest file size for email and upload limits',
    quality: 48,
    maxDimension: 1280,
  },
};

export function getPresetConfig(preset: Exclude<CompressionPreset, 'custom'>): PresetConfig {
  return COMPRESSION_PRESETS[preset];
}
