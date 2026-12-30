// Popup script: loads notes for the currently open YouTube video and seeks on click.
(() => {
  const videoTitleEl = document.getElementById("video-title");
  const notesListEl = document.getElementById("notes-list");
  const emptyStateEl = document.getElementById("empty-state");
  const noteCountEl = document.getElementById("note-count");
  const addNoteBtn = document.getElementById("add-note-btn");
  const exportBtn = document.getElementById("export-btn");
  const allNotesBtn = document.getElementById("all-notes-btn");

  let activeTabId = null;
  let currentVideoId = null;
  let currentVideoTitle = "";
  let editingNoteId = null;
  let currentNotes = [];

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

  async function refreshNotes() {
    if (!currentVideoId) {
      return;
    }
    currentNotes = await window.YTNotesStorage.getNotesForVideo(currentVideoId);
    renderNotes(currentNotes);
  }

  function renderNotes(notes) {
    notesListEl.textContent = "";
    noteCountEl.textContent = `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;
    exportBtn.hidden = notes.length === 0;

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
      const isEditing = editingNoteId === note.id;
      const li = document.createElement("li");
      li.className = isEditing ? "note-item is-editing" : "note-item";
      if (!isEditing) {
        li.title = `Jump to ${window.YTNotesStorage.formatTime(note.timestamp)}`;
      }

      const topRow = document.createElement("div");
      topRow.className = "note-top";

      const meta = document.createElement("div");
      meta.className = "note-meta";

      const badge = document.createElement("span");
      badge.className = "timestamp-badge";
      badge.textContent = window.YTNotesStorage.formatTime(note.timestamp);

      const dateEl = document.createElement("span");
      dateEl.className = "note-date";
      dateEl.textContent = formatDate(note.createdAt);

      meta.appendChild(badge);
      meta.appendChild(dateEl);

      const actions = document.createElement("div");
      actions.className = "note-actions";

      if (!isEditing) {
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "icon-btn";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          editingNoteId = note.id;
          renderNotes(currentNotes);
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "icon-btn icon-btn-danger";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", async (event) => {
          event.stopPropagation();
          await window.YTNotesStorage.deleteNote(note.id);
          await refreshNotes();
        });

        actions.appendChild(editBtn);
        actions.appendChild(deleteBtn);
      }

      topRow.appendChild(meta);
      topRow.appendChild(actions);
      li.appendChild(topRow);

      if (isEditing) {
        const textarea = document.createElement("textarea");
        textarea.className = "edit-textarea";
        textarea.value = note.text;

        const controls = document.createElement("div");
        controls.className = "edit-controls";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-secondary";
        cancelBtn.textContent = "Cancel";

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary";
        saveBtn.textContent = "Save";

        const saveEdit = async () => {
          const updatedText = textarea.value.trim();
          if (updatedText) {
            await window.YTNotesStorage.updateNote(note.id, updatedText);
          }
          editingNoteId = null;
          await refreshNotes();
        };

        cancelBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          editingNoteId = null;
          renderNotes(currentNotes);
        });

        saveBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          saveEdit();
        });

        textarea.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            editingNoteId = null;
            renderNotes(currentNotes);
          } else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            saveEdit();
          }
        });

        controls.appendChild(cancelBtn);
        controls.appendChild(saveBtn);
        li.appendChild(textarea);
        li.appendChild(controls);

        // Focus textarea after inserting into DOM.
        queueMicrotask(() => {
          textarea.focus();
          textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        });
      } else {
        const textEl = document.createElement("div");
        textEl.className = "note-text";
        textEl.textContent = note.text;
        li.appendChild(textEl);

        li.addEventListener("click", () => {
          seekVideo(note.timestamp);
        });
      }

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

    currentVideoTitle =
      videoInfo?.videoTitle ||
      (tab.title ? tab.title.replace(/\s*-\s*YouTube$/, "").trim() : "YouTube Video");
    videoTitleEl.textContent = currentVideoTitle;
    addNoteBtn.hidden = false;

    await refreshNotes();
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

  exportBtn.addEventListener("click", () => {
    if (currentNotes.length === 0) {
      return;
    }
    const markdown = window.YTNotesStorage.notesToMarkdown(currentNotes, currentVideoTitle);
    const filename = `${window.YTNotesStorage.sanitizeFilename(currentVideoTitle)}-notes.md`;
    window.YTNotesStorage.downloadMarkdownFile(filename, markdown);
  });

  allNotesBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("notes/notes.html") });
  });

  init();
})();
