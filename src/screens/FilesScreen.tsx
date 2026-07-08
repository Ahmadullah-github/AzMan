import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { DownloadCard } from '../components/DownloadCard';
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { colors, radius, spacing } from '../theme';
import { DownloadItem, FileCategory } from '../types/download';

const categories: FileCategory[] = ['movies', 'music', 'images', 'documents', 'files'];

export function FilesScreen() {
  const [selectedCategory, setSelectedCategory] = useState<FileCategory>('files');
  const [query, setQuery] = useState('');
  const [renameId, setRenameId] = useState<string | undefined>();
  const [renameText, setRenameText] = useState('');
  const files = useDownloadStore((state) => state.files);
  const renameFile = useDownloadStore((state) => state.renameFile);
  const deleteFile = useDownloadStore((state) => state.deleteFile);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return files.filter((item) => {
      const categoryMatches = item.category === selectedCategory;
      const queryMatches = !normalized || item.fileName.toLowerCase().includes(normalized);
      return categoryMatches && queryMatches;
    });
  }, [files, query, selectedCategory]);

  function beginRename(item: DownloadItem) {
    setRenameId(item.id);
    setRenameText(item.fileName);
  }

  function saveRename() {
    if (renameId) {
      renameFile(renameId, renameText);
    }
    setRenameId(undefined);
    setRenameText('');
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{faAf.tabs.files}</Text>
        <TextInput
          onChangeText={setQuery}
          placeholder="جستجوی فایل"
          placeholderTextColor={colors.muted}
          style={styles.search}
          textAlign="right"
          value={query}
        />
      </View>

      <View style={styles.categoryRow}>
        {categories.map((category) => (
          <Pressable
            key={category}
            onPress={() => setSelectedCategory(category)}
            style={[styles.categoryChip, selectedCategory === category && styles.selectedCategoryChip]}
          >
            <Text style={[styles.categoryText, selectedCategory === category && styles.selectedCategoryText]}>
              {faAf.categories[category]}
            </Text>
          </Pressable>
        ))}
      </View>

      {!filtered.length ? <EmptyState title={files.length ? 'در این دسته فایلی نیست.' : faAf.empty.files} /> : null}

      {filtered.map((item) => (
        <View key={item.id} style={styles.fileBlock}>
          <DownloadCard
            item={item}
            compact
            onOpen={() => openFile(item)}
            onShare={() => shareFile(item)}
          />
          {renameId === item.id ? (
            <View style={styles.renameBox}>
              <TextInput
                onChangeText={setRenameText}
                style={styles.renameInput}
                textAlign="right"
                value={renameText}
              />
              <View style={styles.renameActions}>
                <ActionButton label={faAf.actions.cancel} onPress={() => setRenameId(undefined)} variant="ghost" style={styles.smallButton} />
                <ActionButton label={faAf.actions.save} onPress={saveRename} variant="primary" style={styles.smallButton} />
              </View>
            </View>
          ) : (
            <View style={styles.fileActions}>
              <ActionButton label={faAf.actions.rename} icon="✎" onPress={() => beginRename(item)} variant="ghost" style={styles.smallButton} />
              <ActionButton label={faAf.actions.delete} icon="×" onPress={() => deleteFile(item.id)} variant="danger" style={styles.smallButton} />
            </View>
          )}
        </View>
      ))}
    </Screen>
  );
}

async function openFile(item: DownloadItem) {
  if (!item.localUri) {
    Alert.alert(faAf.actions.open, 'آدرس فایل هنوز آماده نیست.');
    return;
  }

  if (Platform.OS !== 'android') {
    Alert.alert(faAf.actions.open, item.localUri);
    return;
  }

  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: item.localUri,
      flags: 1,
    });
  } catch {
    Alert.alert(faAf.actions.open, 'این فایل از داخل محیط فعلی باز نشد.');
  }
}

async function shareFile(item: DownloadItem) {
  if (!item.localUri) {
    Alert.alert(faAf.actions.share, 'آدرس فایل هنوز آماده نیست.');
    return;
  }

  const available = await Sharing.isAvailableAsync();

  if (!available) {
    Alert.alert(faAf.actions.share, 'شریک ساختن در این دستگاه در دسترس نیست.');
    return;
  }

  try {
    await Sharing.shareAsync(item.localUri);
  } catch {
    Alert.alert(faAf.actions.share, 'این فایل از داخل محیط فعلی شریک ساخته نشد.');
  }
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  search: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontFamily: 'sans-serif',
    fontSize: 15,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    writingDirection: 'rtl',
  },
  categoryRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  categoryChip: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedCategoryChip: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  categoryText: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 13,
    fontWeight: '800',
    writingDirection: 'rtl',
  },
  selectedCategoryText: {
    color: colors.primary,
  },
  fileBlock: {
    gap: spacing.sm,
  },
  fileActions: {
    flexDirection: 'row-reverse',
    gap: spacing.sm,
  },
  smallButton: {
    flex: 1,
    minHeight: 38,
  },
  renameBox: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  renameInput: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontFamily: 'sans-serif',
    minHeight: 44,
    paddingHorizontal: spacing.md,
    writingDirection: 'rtl',
  },
  renameActions: {
    flexDirection: 'row-reverse',
    gap: spacing.sm,
  },
});
