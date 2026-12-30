# YouTube Lecture Notes

A lightweight Chrome extension (Manifest V3, plain HTML/CSS/JS) for saving timestamped lecture notes while watching YouTube videos and jumping back to them anytime.

## Features
- **Quick Note Shortcut (`Alt+Shift+N`)**: Opens a floating note box over the YouTube player, pauses playback while you type, isolates YouTube's keyboard shortcuts, saves on `Enter` / cancels on `Esc`, and resumes playback if it was playing. Customizable at `chrome://extensions/shortcuts`.
- **Video Popup & Timestamp Seeking**: Lists all notes for the current video sorted by timestamp; click any note to seek directly to that moment.
- **Edit & Delete**: Inline editing and one-click deletion in both the popup and the All Notes page.
- **All Notes Page**: Groups all notes by video, supports live search across video titles and note text, and opens any note directly on YouTube at its saved timestamp.
- **Markdown Export**: Export notes for a single video or all notes as a `.md` file with clickable YouTube timestamp links.
- **Privacy-First**: Stores everything locally in `chrome.storage.local` with no backend and minimal permissions (`storage`, `activeTab`, and `https://www.youtube.com/*` content scripts).

## Install Locally (Chrome / Edge / Brave)
1. Clone or download this repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Open any YouTube video and press `Alt+Shift+N` to save your first note!
