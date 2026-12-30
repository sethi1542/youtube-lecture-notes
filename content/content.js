// Content script injected into YouTube pages.
// Handles the floating note overlay, pause/resume, shortcut isolation, and SPA navigation.
(() => {
  const OVERLAY_ID = "yt-lecture-notes-overlay";
  const TOAST_ID = "yt-lecture-notes-toast";

  let overlayState = null; // { element, video, wasPlaying, videoId, videoTitle, timestamp }
  let toastTimeout = null;
  let lastUrl = window.location.href;

  function getVideoIdFromUrl(urlString = window.location.href) {
    try {
      const url = new URL(urlString);
      if (url.pathname === "/watch") {
        return url.searchParams.get("v");
      }
      const liveMatch = url.pathname.match(/^\/live\/([^/?]+)/);
      if (liveMatch) {
        return liveMatch[1];
      }
      return null;
    } catch {
      return null;
    }
  }

  function getVideoTitle() {
    const selectors = [
      "h1.ytd-watch-metadata yt-formatted-string",
      "ytd-watch-metadata h1 yt-formatted-string",
      "h1.title yt-formatted-string"
    ];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        return el.textContent.trim();
      }
    }
    return document.title.replace(/\s*-\s*YouTube$/, "").trim() || "Untitled YouTube Video";
  }

  function getVideoElement() {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function getPlayerContainer() {
    return document.querySelector("#movie_player") || document.querySelector("ytd-player") || document.body;
  }

  function showToast(message) {
    const existing = document.getElementById(TOAST_ID);
    if (existing) {
      existing.remove();
    }
    if (toastTimeout) {
      clearTimeout(toastTimeout);
    }

    const toast = document.createElement("div");
    toast.id = TOAST_ID;
    toast.textContent = message;

    const container = getPlayerContainer();
    container.appendChild(toast);

    toastTimeout = setTimeout(() => {
      toast.remove();
      toastTimeout = null;
    }, 2200);
  }

  function closeOverlay({ shouldResume = true } = {}) {
    if (!overlayState) {
      return;
    }

    const { element, video, wasPlaying } = overlayState;
    element.remove();
    overlayState = null;

    if (shouldResume && wasPlaying && video && document.contains(video)) {
      video.play().catch(() => {
        // Ignore autoplay policy errors if playback cannot resume automatically.
      });
    }
  }

  function openNoteOverlay() {
    // If already open, just focus the textarea.
    if (overlayState) {
      const existingInput = overlayState.element.querySelector("textarea");
      if (existingInput) {
        existingInput.focus();
      }
      return;
    }

    const videoId = getVideoIdFromUrl();
    const video = getVideoElement();

    if (!videoId || !video) {
      showToast("Open a YouTube video to save a lecture note.");
      return;
    }

    const wasPlaying = !video.paused && !video.ended;
    const timestamp = Math.floor(video.currentTime);
    const videoTitle = getVideoTitle();

    if (wasPlaying) {
      video.pause();
    }

    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Add lecture note");

    const formattedTime = window.YTNotesStorage.formatTime(timestamp);

    overlay.innerHTML = `
      <div class="ytln-header">
        <span class="ytln-badge">${formattedTime}</span>
        <span class="ytln-title">Add Lecture Note</span>
      </div>
      <textarea
        class="ytln-textarea"
        rows="3"
        placeholder="Type your note... (Enter to save, Shift+Enter for new line, Esc to cancel)"
      ></textarea>
      <div class="ytln-footer">
        <span class="ytln-hint">Enter = Save · Esc = Cancel</span>
        <div class="ytln-actions">
          <button type="button" class="ytln-btn ytln-btn-secondary" data-action="cancel">Cancel</button>
          <button type="button" class="ytln-btn ytln-btn-primary" data-action="save">Save</button>
        </div>
      </div>
    `;

    const textarea = overlay.querySelector(".ytln-textarea");
    const cancelBtn = overlay.querySelector('[data-action="cancel"]');
    const saveBtn = overlay.querySelector('[data-action="save"]');

    async function handleSave() {
      const text = textarea.value.trim();
      if (!text) {
        closeOverlay({ shouldResume: true });
        return;
      }

      await window.YTNotesStorage.addNote({
        videoId,
        videoTitle,
        timestamp,
        text
      });

      closeOverlay({ shouldResume: true });
      showToast(`Note saved at ${formattedTime}`);
    }

    // Prevent YouTube's global keyboard shortcuts (Space, K, J, L, F, M, arrows, etc.)
    // from firing while the user is typing in the overlay.
    const stopKeyPropagation = (event) => {
      event.stopPropagation();
    };

    overlay.addEventListener("keydown", stopKeyPropagation);
    overlay.addEventListener("keyup", stopKeyPropagation);
    overlay.addEventListener("keypress", stopKeyPropagation);

    // Also stop click propagation so clicking the overlay doesn't toggle YouTube play/pause.
    overlay.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    textarea.addEventListener("keydown", (event) => {
      event.stopPropagation();

      if (event.key === "Escape") {
        event.preventDefault();
        closeOverlay({ shouldResume: true });
        return;
      }

      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleSave();
      }
    });

    cancelBtn.addEventListener("click", () => {
      closeOverlay({ shouldResume: true });
    });

    saveBtn.addEventListener("click", () => {
      handleSave();
    });

    const container = getPlayerContainer();
    container.appendChild(overlay);

    overlayState = {
      element: overlay,
      video,
      wasPlaying,
      videoId,
      videoTitle,
      timestamp
    };

    textarea.focus();
  }

  // Handle YouTube's single-page navigation so switching videos without a full reload
  // closes any stale overlay cleanly and always reads the new video's metadata.
  function handleNavigation() {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      closeOverlay({ shouldResume: false });
    }
  }

  document.addEventListener("yt-navigate-start", () => {
    closeOverlay({ shouldResume: false });
  });
  document.addEventListener("yt-navigate-finish", handleNavigation);
  window.addEventListener("popstate", handleNavigation);

  // Listen for messages from background.js (keyboard shortcut) and popup.js.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "OPEN_NOTE_OVERLAY") {
      openNoteOverlay();
      sendResponse({ ok: true });
      return;
    }

    if (message?.type === "GET_VIDEO_INFO") {
      const videoId = getVideoIdFromUrl();
      const video = getVideoElement();
      sendResponse({
        videoId,
        videoTitle: videoId ? getVideoTitle() : null,
        currentTime: video ? Math.floor(video.currentTime) : 0
      });
      return;
    }

    if (message?.type === "SEEK_TO") {
      const video = getVideoElement();
      const targetTime = Number(message.timestamp);
      if (video && Number.isFinite(targetTime) && targetTime >= 0) {
        video.currentTime = targetTime;
        showToast(`Jumped to ${window.YTNotesStorage.formatTime(targetTime)}`);
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false });
      }
    }
  });
})();
