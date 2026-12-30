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

  async function updateNote(id, newText) {
    const trimmed = newText.trim();
    if (!trimmed) {
      return null;
    }

    const notes = await getAllNotes();
    let updated = null;
    const nextNotes = notes.map((note) => {
      if (note.id === id) {
        updated = { ...note, text: trimmed };
        return updated;
      }
      return note;
    });

    if (updated) {
      await chrome.storage.local.set({ [STORAGE_KEY]: nextNotes });
    }
    return updated;
  }

  async function deleteNote(id) {
    const notes = await getAllNotes();
    const nextNotes = notes.filter((note) => note.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEY]: nextNotes });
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

  function buildYouTubeTimestampUrl(videoId, timestamp) {
    const secs = Math.max(0, Math.floor(timestamp));
    return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${secs}s`;
  }

  function groupNotesByVideo(notes) {
    const groupsMap = new Map();

    for (const note of notes) {
      let group = groupsMap.get(note.videoId);
      if (!group) {
        group = {
          videoId: note.videoId,
          videoTitle: note.videoTitle || "Untitled YouTube Video",
          latestCreatedAt: note.createdAt || "",
          notes: []
        };
        groupsMap.set(note.videoId, group);
      }

      if (note.videoTitle) {
        group.videoTitle = note.videoTitle;
      }
      if (note.createdAt && note.createdAt > group.latestCreatedAt) {
        group.latestCreatedAt = note.createdAt;
      }
      group.notes.push(note);
    }

    const groups = Array.from(groupsMap.values());
    for (const group of groups) {
      group.notes.sort((a, b) => a.timestamp - b.timestamp);
    }
    groups.sort((a, b) => b.latestCreatedAt.localeCompare(a.latestCreatedAt));
    return groups;
  }

  function notesToMarkdown(notes, documentTitle = "YouTube Lecture Notes") {
    const groups = groupNotesByVideo(notes);
    const lines = [`# ${documentTitle}`, ""];

    for (const group of groups) {
      lines.push(`## ${group.videoTitle}`);
      lines.push(`Video: https://www.youtube.com/watch?v=${encodeURIComponent(group.videoId)}`);
      lines.push("");

      for (const note of group.notes) {
        const timeLabel = formatTime(note.timestamp);
        const url = buildYouTubeTimestampUrl(note.videoId, note.timestamp);
        const indentedText = note.text.replace(/\r?\n/g, "\n  ");
        lines.push(`- **[${timeLabel}](${url})** — ${indentedText}`);
      }

      lines.push("");
    }

    return lines.join("\n").trimEnd() + "\n";
  }

  function sanitizeFilename(name) {
    return (name || "youtube-lecture-notes")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "youtube-lecture-notes";
  }

  function downloadMarkdownFile(filename, markdownContent) {
    const blob = new Blob([markdownContent], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename.endsWith(".md") ? filename : `${filename}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.YTNotesStorage = {
    getAllNotes,
    getNotesForVideo,
    addNote,
    updateNote,
    deleteNote,
    formatTime,
    buildYouTubeTimestampUrl,
    groupNotesByVideo,
    notesToMarkdown,
    sanitizeFilename,
    downloadMarkdownFile
  };
})();
