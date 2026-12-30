// Background service worker: listens for the keyboard shortcut command
// and tells the active YouTube tab's content script to open the note box.

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "open-note-box") {
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "OPEN_NOTE_OVERLAY" });
  } catch {
    // Ignore errors when the shortcut is pressed on non-YouTube tabs
    // or before a YouTube tab has finished loading the content script.
  }
});
