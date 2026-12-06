import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { Mascot } from '@/components/brand/mascot';
import { Button, Chip, Field, FieldError, Icon, Sheet, showToast, Text, useInputStyle } from '@/components/ui';
import type { Category } from '@/db';
import { CATEGORY_ICONS, categoryIcon } from '@/features/money/category-icon';
import { createCategory, deleteCategory, restoreCategory, updateCategory, useCategories, useCategory } from '@/features/money/queries';
import { useAsyncAction } from '@/lib/use-async-action';
import { useConfirm } from '@/lib/use-confirm';
import { useDirty } from '@/lib/use-dirty';
import { useTheme } from '@/theme';

type Kind = Category['type'];

/** Add (`id = new`, optional `type`) or edit a category. */
export default function CategoryScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const isNew = id === 'new';
  const { row, loaded } = useCategory(isNew ? '' : id);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/categories'));
  if (!isNew && !row) return loaded ? <NotFound onClose={close} /> : null;
  return <CategoryForm key={row?.id ?? 'new'} existing={row} initialType={type === 'income' ? 'income' : 'expense'} onClose={close} />;
}

function CategoryForm({ existing, initialType, onClose }: { existing?: Category; initialType: Kind; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const input = useInputStyle();
  const all = useCategories();
  const { armed, confirm } = useConfirm();
  const { busy, failed, run } = useAsyncAction();
  const th = i18n.language === 'th';

  const [type, setType] = useState<Kind>(existing?.type ?? initialType);
  const [nameTh, setNameTh] = useState(existing?.nameTh ?? '');
  const [nameEn, setNameEn] = useState(existing?.nameEn ?? '');
  const [icon, setIcon] = useState<string>(existing ? categoryIcon(existing.icon) : 'tag');
  const [showErrors, setShowErrors] = useState(false);
  const dirty = useDirty({ type, nameTh, nameEn, icon });

  const thName = nameTh.trim() || nameEn.trim();
  const enName = nameEn.trim() || nameTh.trim();
  const clash = all.some((c) => c.id !== existing?.id && c.type === type && (c.nameTh.trim().toLowerCase() === thName.toLowerCase() || c.nameEn.trim().toLowerCase() === enName.toLowerCase()));
  const nameError = !thName ? t('areas.name_required') : clash ? t('categories.duplicate') : null;

  const save = () => {
    if (nameError) {
      setShowErrors(true);
      return;
    }
    // One name is enough: it fills in for the other language.
    void run(async () => {
      if (existing) await updateCategory(existing.id, { nameTh: thName, nameEn: enName, icon });
      else await createCategory({ nameTh: thName, nameEn: enName, type, icon });
      showToast(t('common.saved'), undefined, 'success');
      onClose();
    });
  };

  return (
    <Sheet
      onClose={onClose}
      dirty={dirty}
      title={existing ? t('categories.edit') : t('categories.add')}
      footer={
        <View style={{ gap: spacing.sm }}>
          <FieldError message={failed ? t('common.save_failed') : null} />
          <Button fullWidth icon="check" label={t('common.save')} disabled={busy} onPress={save} />
          {existing ? (
            <Button
              fullWidth
              variant="ghost"
              icon="trash-2"
              label={armed ? t('tasks.delete_confirm') : t('common.delete')}
              accessibilityHint={t('categories.delete_hint')}
              disabled={busy}
              onPress={() =>
                confirm(() =>
                  void run(async () => {
                    await deleteCategory(existing.id);
                    showToast(t('common.deleted'), { label: t('common.undo'), onPress: () => void restoreCategory(existing.id) }, 'warning');
                    onClose();
                  }),
                )
              }
            />
          ) : null}
        </View>
      }
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.xl, gap: spacing.xl }}>
        {existing ? null : (
          <Field label={t('categories.type')} icon="layers">
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Chip label={t('money.expense')} selected={type === 'expense'} onPress={() => setType('expense')} />
              <Chip label={t('money.income')} selected={type === 'income'} onPress={() => setType('income')} />
            </View>
          </Field>
        )}

        <Field label={t('areas.name_th')} icon="type">
          <TextInput autoFocus={!existing && th} value={nameTh} onChangeText={setNameTh} placeholder={t('categories.name_placeholder_th')} placeholderTextColor={colors.textTertiary} accessibilityLabel={t('areas.name_th')} style={input(nameError, showErrors)} />
        </Field>
        <Field label={t('areas.name_en')} icon="type">
          <TextInput autoFocus={!existing && !th} value={nameEn} onChangeText={setNameEn} placeholder={t('categories.name_placeholder_en')} placeholderTextColor={colors.textTertiary} accessibilityLabel={t('areas.name_en')} style={input(nameError, showErrors)} />
          <Text variant="caption" color="textTertiary">{t('categories.name_hint')}</Text>
          <FieldError message={showErrors ? nameError : null} />
        </Field>

        <Field label={t('areas.icon')} icon="grid">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {CATEGORY_ICONS.map((name) => {
              const selected = icon === name;
              return (
                <Pressable
                  key={name}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={name}
                  onPress={() => setIcon(name)}
                  style={{ width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primary : colors.surface, borderWidth: 1, borderColor: selected ? colors.primary : colors.border }}
                >
                  <Icon name={name} size={18} tone={selected ? colors.onPrimary : colors.textSecondary} />
                </Pressable>
              );
            })}
          </View>
        </Field>
      </ScrollView>
    </Sheet>
  );
}

function NotFound({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <Sheet onClose={onClose}>
      <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.xxl }}>
        <Mascot pose="search" size={104} />
        <Text variant="heading" align="center">{t('money.not_found')}</Text>
        <Button label={t('common.close')} variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
