import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, Card, Chip, Icon, IconButton, PressableScale, Screen, Text } from '@/components/ui';
import type { Category } from '@/db';
import { categoryIcon } from '@/features/money/category-icon';
import { moveCategory, useCategories } from '@/features/money/queries';
import { background } from '@/lib/background';
import { useTheme } from '@/theme';

type Kind = Category['type'];

/** Income and expense categories: add, rename, change icon, reorder, hide. */
export default function CategoriesScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radius, motion } = useTheme();
  const all = useCategories();
  const [kind, setKind] = useState<Kind>('expense');
  const list = all.filter((c) => c.type === kind);
  const th = i18n.language === 'th';
  const label = (c: Category) => (th ? c.nameTh : c.nameEn);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/money'));
  const open = (id: string) => router.push({ pathname: '/category/[id]', params: id === 'new' ? { id, type: kind } : { id } });
  const move = (id: string, dir: -1 | 1) => background(moveCategory(all, id, dir), 'Reorder category');

  return (
    <Screen maxWidth={720}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: -spacing.sm }}>
        <IconButton icon="chevron-left" label={t('common.back')} onPress={back} />
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>{t('categories.title')}</Text>
        <IconButton icon="plus" label={t('categories.add')} color="primary" filled onPress={() => open('new')} />
      </View>
      <Text variant="bodySm" color="textSecondary">{t('categories.intro')}</Text>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Chip label={t('money.expense')} selected={kind === 'expense'} onPress={() => setKind('expense')} />
        <Chip label={t('money.income')} selected={kind === 'income'} onPress={() => setKind('income')} />
      </View>

      <Animated.View key={kind} entering={FadeIn.duration(motion.base)} style={{ gap: spacing.md }}>
        <Card padding="md" style={{ gap: 0, paddingVertical: spacing.xs }}>
          {list.map((c, i) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={t('categories.edit_named', { name: label(c) })}
                onPress={() => open(c.id)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}
              >
                <View style={{ width: 32, height: 32, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={categoryIcon(c.icon)} size={16} />
                </View>
                <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{label(c)}</Text>
              </PressableScale>
              <IconButton icon="chevron-up" label={t('categories.move_up', { name: label(c) })} disabled={i === 0} onPress={() => move(c.id, -1)} />
              <IconButton icon="chevron-down" label={t('categories.move_down', { name: label(c) })} disabled={i === list.length - 1} onPress={() => move(c.id, 1)} />
            </View>
          ))}
          {list.length === 0 ? <Text variant="bodySm" color="textSecondary" style={{ paddingVertical: spacing.md }}>{t('categories.empty')}</Text> : null}
        </Card>
        <Button variant="secondary" icon="plus" label={t(kind === 'expense' ? 'categories.add_expense' : 'categories.add_income')} onPress={() => open('new')} />
      </Animated.View>
    </Screen>
  );
}
