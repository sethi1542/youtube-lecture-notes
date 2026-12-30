// Popup script: loads notes for the currently open YouTube video and seeks on click.
(() => {
  const videoTitleEl = document.getElementById("video-title");
  const notesListEl = document.getElementById("notes-list");
  const emptyStateEl = document.getElementById("empty-state");
  const noteCountEl = document.getElementById("note-count");
  const addNoteBtn = document.getElementById("add-note-btn");

  let activeTabId = null;
  let currentVideoId = null;

  function extractVideoId(urlString) {
    if (!urlString) {
      return null;
    }
    try {
      const url = new URL(urlString);
      if (url.hostname !== "www.youtube.com" && url.hostname !== "youtube.com") {
        return null;
      }
      if (url.pathname === "/watch") {
        return url.searchParams.get("v");
      }
      const liveMatch = url.pathname.match(/^\/live\/([^/?]+)/);
      return liveMatch ? liveMatch[1] : null;
    } catch {
      return null;
    }
  }

  function formatDate(isoString) {
    try {
      return new Date(isoString).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric"
      });
    } catch {
      return "";
    }
  }

  function showEmptyState(title, detail) {
    notesListEl.hidden = true;
    emptyStateEl.hidden = false;
    emptyStateEl.textContent = "";

    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("p");
    p.textContent = detail;

    emptyStateEl.appendChild(strong);
    emptyStateEl.appendChild(p);
  }

  async function seekVideo(timestamp) {
    if (!activeTabId) {
      return;
    }
    try {
      await chrome.tabs.sendMessage(activeTabId, {
        type: "SEEK_TO",
        timestamp
      });
    } catch {
      // Tab may have navigated away or been reloaded.
    }
  }

  function renderNotes(notes) {
    notesListEl.textContent = "";
    noteCountEl.textContent = `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;

    if (notes.length === 0) {
      showEmptyState(
        "No notes for this video yet",
        "Press Alt+Shift+N (or click + Note) to save your first timestamped note."
      );
      return;
    }

    emptyStateEl.hidden = true;
    notesListEl.hidden = false;

    for (const note of notes) {
      const li = document.createElement("li");
      li.className = "note-item";
      li.title = `Jump to ${window.YTNotesStorage.formatTime(note.timestamp)}`;

      const topRow = document.createElement("div");
      topRow.className = "note-top";

      const badge = document.createElement("span");
      badge.className = "timestamp-badge";
      badge.textContent = window.YTNotesStorage.formatTime(note.timestamp);

      const dateEl = document.createElement("span");
      dateEl.className = "note-date";
      dateEl.textContent = formatDate(note.createdAt);

      topRow.appendChild(badge);
      topRow.appendChild(dateEl);

      const textEl = document.createElement("div");
      textEl.className = "note-text";
      textEl.textContent = note.text;

      li.appendChild(topRow);
      li.appendChild(textEl);

      li.addEventListener("click", () => {
        seekVideo(note.timestamp);
      });

      notesListEl.appendChild(li);
    }
  }

  async function init() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      videoTitleEl.textContent = "No active tab";
      showEmptyState("Open a YouTube video", "Your notes for the active video will appear here.");
      return;
    }

    activeTabId = tab.id;
    let videoInfo = null;

    // Ask the content script for the latest SPA video info first.
    try {
      videoInfo = await chrome.tabs.sendMessage(activeTabId, { type: "GET_VIDEO_INFO" });
    } catch {
      // Fallback to tab.url if content script is not running on this page.
    }

    currentVideoId = videoInfo?.videoId || extractVideoId(tab.url);

    if (!currentVideoId) {
      videoTitleEl.textContent = "Not on a YouTube video";
      addNoteBtn.hidden = true;
      noteCountEl.textContent = "";
      showEmptyState(
        "Open a YouTube video",
        "Visit any YouTube watch page to take and view timestamped notes."
      );
      return;
    }

    videoTitleEl.textContent =
      videoInfo?.videoTitle ||
      (tab.title ? tab.title.replace(/\s*-\s*YouTube$/, "").trim() : "YouTube Video");
    addNoteBtn.hidden = false;

    const notes = await window.YTNotesStorage.getNotesForVideo(currentVideoId);
    renderNotes(notes);
  }

  addNoteBtn.addEventListener("click", async () => {
    if (!activeTabId) {
      return;
    }
    try {
      await chrome.tabs.sendMessage(activeTabId, { type: "OPEN_NOTE_OVERLAY" });
      window.close();
    } catch {
      // Ignore if content script is unavailable.
    }
  });

  init();
})();
