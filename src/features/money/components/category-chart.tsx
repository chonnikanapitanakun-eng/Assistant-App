import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Icon, Text } from '@/components/ui';
import { formatMoney } from '@/lib/currency';
import { useTheme } from '@/theme';

import { categoryIcon } from '../category-icon';
import { topWithOther } from '../model';

type Row = { categoryId: string | null; total: number };
type Cat = { id: string; nameEn: string; nameTh: string; icon: string | null };
export type ChartMode = 'bar' | 'donut';

/**
 * Categorical slots 1–5 in fixed order (validated: adjacent CVD ΔE ≥ 11 both modes; the light
 * slots under 3:1 are relieved by the legend, which labels every slice with name, amount and %).
 * "Other" is neutral, never a sixth hue.
 */
const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'],
};

/**
 * Totals by category for one period. `bar`: one series, one hue, horizontal bars from a shared
 * baseline. `donut`: part-to-whole with the total in the middle and a legend listing every slice.
 * Both fold everything past the top 5 into "Other".
 */
export function CategoryChart({ rows, categories, currency, mode }: { rows: Row[]; categories: Cat[]; currency: string; mode: ChartMode }) {
  const { t, i18n } = useTranslation();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const data = topWithOther(rows);
  const name = (id: string | null) => {
    if (id === '__other') return t('money.other');
    const c = id ? byId.get(id) : undefined;
    return c ? (i18n.language === 'th' ? c.nameTh : c.nameEn) : t('money.uncategorised');
  };
  const icon = (id: string | null) => (id === '__other' ? 'more-horizontal' : categoryIcon(byId.get(id ?? '')?.icon));
  const fmt = (n: number) => formatMoney(n, currency, 'en-GB');
  const items = data.map((d) => ({ key: d.categoryId ?? 'none', label: name(d.categoryId), icon: icon(d.categoryId), total: d.total, other: d.categoryId === '__other' }));
  return mode === 'donut' ? <Donut items={items} fmt={fmt} /> : <Bars items={items} fmt={fmt} />;
}

type Item = { key: string; label: string; icon: ReturnType<typeof categoryIcon>; total: number; other: boolean };

function Bars({ items, fmt }: { items: Item[]; fmt: (n: number) => string }) {
  const { colors, spacing } = useTheme();
  const max = Math.max(...items.map((d) => d.total), 1);
  return (
    <View accessibilityRole="summary" style={{ gap: spacing.md }}>
      {items.map((d) => (
        <View key={d.key} accessible accessibilityLabel={`${d.label}: ${fmt(d.total)}`} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name={d.icon} size={14} color="textSecondary" />
            <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{d.label}</Text>
            <Text variant="label" weight="semibold" style={{ fontVariant: ['tabular-nums'] }}>{fmt(d.total)}</Text>
          </View>
          <View style={{ height: 10, borderRadius: 2, backgroundColor: colors.surfaceMuted }}>
            <View style={{ width: `${Math.max((d.total / max) * 100, 2)}%`, height: '100%', backgroundColor: colors.chart, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const SIZE = 168;
const STROKE = 26;
const R = (SIZE - STROKE) / 2;
const C = SIZE / 2;

/** Arc path along the ring's centre line, clockwise from 12 o'clock. */
function arc(from: number, to: number): string {
  const pt = (f: number) => {
    const a = f * 2 * Math.PI - Math.PI / 2;
    return `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
  };
  return `M ${pt(from)} A ${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${pt(to)}`;
}

function Donut({ items, fmt }: { items: Item[]; fmt: (n: number) => string }) {
  const { t } = useTranslation();
  const { colors, spacing, radius, isDark } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const palette = isDark ? SERIES.dark : SERIES.light;
  const total = items.reduce((s, d) => s + d.total, 0);
  const color = (d: Item, i: number) => (d.other ? colors.textTertiary : palette[i % palette.length]);
  const pct = (n: number) => `${total ? Math.round((n / total) * 1000) / 10 : 0}%`;
  // 2px surface gap between slices, as a fraction of the circumference (none for a single slice).
  const gap = items.length > 1 ? 2 / (2 * Math.PI * R) : 0;

  let acc = 0;
  const slices = items.map((d, i) => {
    const from = acc / total;
    acc += d.total;
    const to = acc / total;
    return { d, i, from, to };
  });
  const focus = items.find((d) => d.key === active);

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: SIZE, height: SIZE }}>
          <Svg width={SIZE} height={SIZE}>
            {items.length === 1 ? (
              <Circle cx={C} cy={C} r={R} stroke={color(items[0], 0)} strokeWidth={STROKE} fill="none" />
            ) : (
              slices.map(({ d, i, from, to }) =>
                to - from > gap ? (
                  <Path
                    key={d.key}
                    d={arc(from + gap / 2, to - gap / 2)}
                    stroke={color(d, i)}
                    strokeWidth={active && active !== d.key ? STROKE - 8 : STROKE}
                    strokeOpacity={active && active !== d.key ? 0.45 : 1}
                    fill="none"
                    // Slices are tappable on iOS/Android; on web react-native-svg leaks responder props to the DOM, and the legend rows below cover it.
                    onPress={Platform.OS === 'web' ? undefined : () => setActive(active === d.key ? null : d.key)}
                  />
                ) : null,
              )
            )}
          </Svg>
          <View style={{ position: 'absolute', inset: STROKE, pointerEvents: 'none', alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>{focus ? focus.label : t('money.total')}</Text>
            <Text variant="subheading" weight="bold" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{fmt(focus ? focus.total : total)}</Text>
            {focus ? <Text variant="caption" color="textSecondary">{pct(focus.total)}</Text> : null}
          </View>
        </View>
      </View>

      <View accessibilityRole="summary" style={{ gap: 2 }}>
        {items.map((d, i) => {
          const on = active === d.key;
          return (
            <Pressable
              key={d.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${d.label}: ${fmt(d.total)}, ${pct(d.total)}`}
              onPress={() => setActive(on ? null : d.key)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: on ? colors.surfaceMuted : 'transparent' }}
            >
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color(d, i) }} />
              <Icon name={d.icon} size={14} color="textSecondary" />
              <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{d.label}</Text>
              <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' }}>{pct(d.total)}</Text>
              <Text variant="label" weight="semibold" style={{ fontVariant: ['tabular-nums'], minWidth: 84, textAlign: 'right' }}>{fmt(d.total)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
