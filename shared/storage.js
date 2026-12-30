// Shared storage and formatting helpers used across content script, popup, and All Notes page.
(() => {
  const STORAGE_KEY = "ytLectureNotes";

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `note_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  async function getAllNotes() {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
  }

  async function getNotesForVideo(videoId) {
    const notes = await getAllNotes();
    return notes
      .filter((note) => note.videoId === videoId)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  async function addNote({ videoId, videoTitle, timestamp, text }) {
    const notes = await getAllNotes();
    const newNote = {
      id: generateId(),
      videoId,
      videoTitle: videoTitle || "Untitled YouTube Video",
      timestamp: Math.max(0, Math.floor(timestamp)),
      text: text.trim(),
      createdAt: new Date().toISOString()
    };

    notes.push(newNote);
    await chrome.storage.local.set({ [STORAGE_KEY]: notes });
    return newNote;
  }

  function formatTime(totalSeconds) {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    const paddedSecs = String(secs).padStart(2, "0");
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${paddedSecs}`;
    }
    return `${mins}:${paddedSecs}`;
  }

  window.YTNotesStorage = {
    getAllNotes,
    getNotesForVideo,
    addNote,
    formatTime
  };
})();
