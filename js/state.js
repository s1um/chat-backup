// 전역 상태, 자주 쓰는 DOM 요소, 토스트·로딩 표시

// ── 상태 ──────────────────────────────────────────
let speakers = [
    { id: 0, name: "나",       color: "#6366f1", align: "flex-end",   name_color: null,      text_color: "#ffffff", avatar: null },
    { id: 1, name: "상대방 A", color: "#e5e7eb", align: "flex-start", name_color: "#6b7280", text_color: "#111827", show_name: true, avatar: null }
];
let nextSpeakerId = 2;

// ── DOM ──────────────────────────────────────────
const messagesContainer = document.getElementById('messages-container');
const emptyState        = document.getElementById('empty-state');
const speakerSelect     = document.getElementById('speaker-select');
const speakerChipList   = document.getElementById('speaker-chip-list');
const newNameInput      = document.getElementById('new-name-input');
const bubbleColorInput  = document.getElementById('bubble-color-input');
const textColorInput    = document.getElementById('text-color-input');
const nameColorInput    = document.getElementById('name-color-input');
const nameColorGroup    = document.getElementById('name-color-group');
const avatarPreview     = document.getElementById('avatar-preview');
const avatarUploadInput = document.getElementById('avatar-upload-input');
const messageInput      = document.getElementById('message-input');
const dynamicStyleTag   = document.getElementById('dynamic-styles');
const toastEl           = document.getElementById('toast');
const pngLoading        = document.getElementById('png-loading');
const loadingText       = document.getElementById('loading-text');
const logHint           = document.getElementById('log-hint');

// ── 토스트 ───────────────────────────────────────
let toastTimer = null;
function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

// ── 로딩 오버레이 ─────────────────────────────────
function showLoading(text) {
    loadingText.textContent = text;
    pngLoading.classList.add('show');
}
function hideLoading() {
    pngLoading.classList.remove('show');
}
