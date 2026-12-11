// Keep the existing storage key so upgrades preserve the saved preference.
const PAUL_CAPTURE_ENABLED_KEY = 'dragCaptureEnabled';

async function isPaulCaptureEnabled() {
  const values = await chrome.storage.local.get(PAUL_CAPTURE_ENABLED_KEY);
  return values[PAUL_CAPTURE_ENABLED_KEY] !== false;
}

async function watchPaulCapture(update) {
  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    const setting = changes[PAUL_CAPTURE_ENABLED_KEY];
    if (area === 'local' && setting) {
      changed = true;
      update(setting.newValue !== false, true);
    }
  });
  const enabled = await isPaulCaptureEnabled();
  if (!changed) update(enabled);
}
