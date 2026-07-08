const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

function hasSendFilter(activity) {
  const filters = activity['intent-filter'] || [];
  return filters.some((filter) =>
    (filter.action || []).some((action) => action.$?.['android:name'] === 'android.intent.action.SEND'),
  );
}

function withAzmanAndroid(config) {
  return withAndroidManifest(config, (mod) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    mainApplication.$ = {
      ...mainApplication.$,
      'android:extractNativeLibs': 'true',
    };
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      mainApplication,
      'EXDevMenuShowFloatingActionButton',
      'false',
    );

    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    mainActivity.$ = {
      ...mainActivity.$,
      'android:launchMode': 'singleTask',
      'android:exported': 'true',
    };

    if (!hasSendFilter(mainActivity)) {
      mainActivity['intent-filter'] = [
        ...(mainActivity['intent-filter'] || []),
        {
          action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
          category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          data: [{ $: { 'android:mimeType': 'text/plain' } }],
        },
      ];
    }

    return mod;
  });
}

module.exports = withAzmanAndroid;
