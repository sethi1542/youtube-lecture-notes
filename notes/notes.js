// All Notes page: groups notes by video, supports live search, edit/delete,
// opening videos at saved timestamps, and Markdown export.
(() => {
  const summaryEl = document.getElementById("summary");
  const searchInput = document.getElementById("search-input");
  const exportAllBtn = document.getElementById("export-all-btn");
  const groupsContainer = document.getElementById("groups-container");
  const emptyStateEl = document.getElementById("empty-state");

  let allNotes = [];
  let searchQuery = "";
  let editingNoteId = null;

  function formatDate(isoString) {
    try {
      return new Date(isoString).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    } catch {
      return "";
    }
  }

  function getFilteredNotes() {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return allNotes;
    }

    return allNotes.filter((note) => {
      const titleMatch = (note.videoTitle || "").toLowerCase().includes(query);
      const textMatch = (note.text || "").toLowerCase().includes(query);
      return titleMatch || textMatch;
    });
  }

  function showEmptyState(title, detail) {
    groupsContainer.textContent = "";
    emptyStateEl.hidden = false;
    emptyStateEl.textContent = "";

    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("p");
    p.textContent = detail;

    emptyStateEl.appendChild(strong);
    emptyStateEl.appendChild(p);
  }

  function render() {
    const filteredNotes = getFilteredNotes();
    const groups = window.YTNotesStorage.groupNotesByVideo(filteredNotes);

    const totalVideos = new Set(allNotes.map((n) => n.videoId)).size;
    if (searchQuery.trim()) {
      summaryEl.textContent = `Showing ${filteredNotes.length} matching ${
        filteredNotes.length === 1 ? "note" : "notes"
      } across ${groups.length} ${groups.length === 1 ? "video" : "videos"}`;
    } else {
      summaryEl.textContent = `${allNotes.length} ${
        allNotes.length === 1 ? "note" : "notes"
      } across ${totalVideos} ${totalVideos === 1 ? "video" : "videos"}`;
    }

    exportAllBtn.disabled = filteredNotes.length === 0;
    exportAllBtn.textContent = searchQuery.trim()
      ? "Export Filtered (.md)"
      : "Export All (.md)";

    if (allNotes.length === 0) {
      showEmptyState(
        "No lecture notes saved yet",
        "Open any YouTube video and press Alt+Shift+N to save your first timestamped note."
      );
      return;
    }

    if (groups.length === 0) {
      showEmptyState(
        "No matching notes found",
        `No notes or video titles matched "${searchQuery.trim()}".`
      );
      return;
    }

    emptyStateEl.hidden = true;
    groupsContainer.textContent = "";

    for (const group of groups) {
      const card = document.createElement("article");
      card.className = "video-card";

      const cardHeader = document.createElement("div");
      cardHeader.className = "video-card-header";

      const heading = document.createElement("div");
      heading.className = "video-heading";

      const videoLink = document.createElement("a");
      videoLink.className = "video-link";
      videoLink.href = `https://www.youtube.com/watch?v=${encodeURIComponent(group.videoId)}`;
      videoLink.target = "_blank";
      videoLink.rel = "noopener noreferrer";
      videoLink.textContent = group.videoTitle;

      const meta = document.createElement("div");
      meta.className = "video-meta";
      meta.textContent = `${group.notes.length} ${group.notes.length === 1 ? "note" : "notes"}`;

      heading.appendChild(videoLink);
      heading.appendChild(meta);

      const exportVideoBtn = document.createElement("button");
      exportVideoBtn.type = "button";
      exportVideoBtn.className = "btn btn-secondary btn-small";
      exportVideoBtn.textContent = "Export .md";
      exportVideoBtn.addEventListener("click", () => {
        const md = window.YTNotesStorage.notesToMarkdown(group.notes, group.videoTitle);
        const filename = `${window.YTNotesStorage.sanitizeFilename(group.videoTitle)}-notes.md`;
        window.YTNotesStorage.downloadMarkdownFile(filename, md);
      });

      cardHeader.appendChild(heading);
      cardHeader.appendChild(exportVideoBtn);
      card.appendChild(cardHeader);

      const list = document.createElement("ul");
      list.className = "notes-list";

      for (const note of group.notes) {
        const isEditing = editingNoteId === note.id;
        const li = document.createElement("li");
        li.className = "note-row";

        const topRow = document.createElement("div");
        topRow.className = "note-top";

        const left = document.createElement("div");
        left.className = "note-left";

        const timestampLink = document.createElement("a");
        timestampLink.className = "timestamp-link";
        timestampLink.href = window.YTNotesStorage.buildYouTubeTimestampUrl(
          note.videoId,
          note.timestamp
        );
        timestampLink.target = "_blank";
        timestampLink.rel = "noopener noreferrer";
        timestampLink.title = "Open video at this timestamp";
        timestampLink.textContent = window.YTNotesStorage.formatTime(note.timestamp);

        const dateEl = document.createElement("span");
        dateEl.className = "note-date";
        dateEl.textContent = formatDate(note.createdAt);

        left.appendChild(timestampLink);
        left.appendChild(dateEl);

        const actions = document.createElement("div");
        actions.className = "note-actions";

        if (!isEditing) {
          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "icon-btn";
          editBtn.textContent = "Edit";
          editBtn.addEventListener("click", () => {
            editingNoteId = note.id;
            render();
          });

          const deleteBtn = document.createElement("button");
          deleteBtn.type = "button";
          deleteBtn.className = "icon-btn icon-btn-danger";
          deleteBtn.textContent = "Delete";
          deleteBtn.addEventListener("click", async () => {
            await window.YTNotesStorage.deleteNote(note.id);
            await loadNotes();
          });

          actions.appendChild(editBtn);
          actions.appendChild(deleteBtn);
        }

        topRow.appendChild(left);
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
          cancelBtn.className = "btn btn-secondary btn-small";
          cancelBtn.textContent = "Cancel";

          const saveBtn = document.createElement("button");
          saveBtn.type = "button";
          saveBtn.className = "btn btn-primary btn-small";
          saveBtn.textContent = "Save";

          const saveEdit = async () => {
            const updatedText = textarea.value.trim();
            if (updatedText) {
              await window.YTNotesStorage.updateNote(note.id, updatedText);
            }
            editingNoteId = null;
            await loadNotes();
          };

          cancelBtn.addEventListener("click", () => {
            editingNoteId = null;
            render();
          });

          saveBtn.addEventListener("click", saveEdit);

          textarea.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              editingNoteId = null;
              render();
            } else if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              saveEdit();
            }
          });

          controls.appendChild(cancelBtn);
          controls.appendChild(saveBtn);
          li.appendChild(textarea);
          li.appendChild(controls);

          queueMicrotask(() => {
            textarea.focus();
            textarea.setSelectionRange(textarea.value.length, textarea.value.length);
          });
        } else {
          const textEl = document.createElement("div");
          textEl.className = "note-text";
          textEl.textContent = note.text;
          li.appendChild(textEl);
        }

        list.appendChild(li);
      }

      card.appendChild(list);
      groupsContainer.appendChild(card);
    }
  }

  async function loadNotes() {
    allNotes = await window.YTNotesStorage.getAllNotes();
    render();
  }

  searchInput.addEventListener("input", (event) => {
    searchQuery = event.target.value;
    render();
  });

  exportAllBtn.addEventListener("click", () => {
    const filteredNotes = getFilteredNotes();
    if (filteredNotes.length === 0) {
      return;
    }
    const title = searchQuery.trim()
      ? `YouTube Lecture Notes (Search: ${searchQuery.trim()})`
      : "YouTube Lecture Notes";
    const md = window.YTNotesStorage.notesToMarkdown(filteredNotes, title);
    const filename = searchQuery.trim()
      ? `youtube-lecture-notes-${window.YTNotesStorage.sanitizeFilename(searchQuery)}.md`
      : "youtube-lecture-notes.md";
    window.YTNotesStorage.downloadMarkdownFile(filename, md);
  });

  // Keep the All Notes page synced if notes are added/edited in another tab.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.ytLectureNotes) {
      loadNotes();
    }
  });

  loadNotes();
})();
