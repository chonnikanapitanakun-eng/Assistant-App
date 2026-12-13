import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { Text } from './text';

type Props = {
  label: string;
  /** What is inside (or already set), shown while collapsed so nothing feels hidden. */
  hint?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
};

/** Collapsible "More options" block: forms show the few fields everyone fills, the rest stays one tap away. */
export function MoreSection({ label, hint, open, onToggle, children }: Props) {
  const { colors, spacing, radius, touchTarget } = useTheme();
  return (
    <View style={{ gap: spacing.xl }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => onToggle(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }}
      >
        <Icon name="sliders" size={16} color="textSecondary" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" weight="semibold">{label}</Text>
          {hint && !open ? <Text variant="caption" color="textSecondary" numberOfLines={1}>{hint}</Text> : null}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textTertiary" />
      </PressableScale>
      {open ? children : null}
    </View>
  );
}
