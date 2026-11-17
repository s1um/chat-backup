// 이벤트 연결과 초기화 — 다른 js 파일을 모두 불러온 뒤 마지막에 실행

// ── 이벤트 바인딩 ─────────────────────────────────
document.getElementById('add-speaker-btn').addEventListener('click',  addSpeaker);
document.getElementById('change-name-btn').addEventListener('click',  changeSpeakerName);
document.getElementById('copy-html-btn').addEventListener('click',    copyMessagesAsHtml);
document.getElementById('export-html-btn').addEventListener('click',  exportHtmlFile);
document.getElementById('export-png-btn').addEventListener('click',   exportPng);
document.getElementById('clear-btn').addEventListener('click',        clearMessages);
document.getElementById('send-btn').addEventListener('click',         sendMessage);
document.getElementById('load-backup-btn').addEventListener('click',  () => document.getElementById('load-backup-input').click());
document.getElementById('load-backup-input').addEventListener('change', e => { loadBackupFile(e.target.files[0]); e.target.value = ''; });
document.getElementById('load-kakao-btn').addEventListener('click',   () => document.getElementById('load-kakao-input').click());
document.getElementById('load-kakao-input').addEventListener('change', e => { loadKakaoTxtFile(e.target.files[0]); e.target.value = ''; });
const dmGuideOverlay = document.getElementById('dm-guide-overlay');
const closeDmGuide   = () => dmGuideOverlay.classList.remove('show');
document.getElementById('load-twitter-dm-btn').addEventListener('click',   () => dmGuideOverlay.classList.add('show'));
document.getElementById('dm-guide-file-btn').addEventListener('click', () => {
    closeDmGuide();
    document.getElementById('load-twitter-dm-input').click();
});
document.getElementById('dm-guide-close-btn').addEventListener('click', closeDmGuide);
dmGuideOverlay.addEventListener('click', e => { if (e.target === dmGuideOverlay) closeDmGuide(); });
document.getElementById('load-twitter-dm-input').addEventListener('change', e => { loadTwitterDmFile(e.target.files[0]); e.target.value = ''; });
dmPickerSearch.addEventListener('input', renderDmPickerList);
dmSelfSelect.addEventListener('change', renderDmPickerList);
dmPickerConfirm.addEventListener('click', importSelectedDmConversation);
document.getElementById('dm-picker-close-btn').addEventListener('click', closeDmPicker);
dmPickerOverlay.addEventListener('click', e => { if (e.target === dmPickerOverlay) closeDmPicker(); });
document.getElementById('img-upload-btn').addEventListener('click',   () => document.getElementById('img-upload-input').click());
document.getElementById('img-upload-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        compressImage(ev.target.result, file.type, src => {
            const s = speakers.find(s => s.id === getCurrentSpeakerId());
            if (s) { addImageToDOM(s, src); messagesContainer.scrollTop = messagesContainer.scrollHeight; }
        });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
});

document.getElementById('img-lightbox').addEventListener('click', () => {
    document.getElementById('img-lightbox').classList.remove('show');
});
document.getElementById('avatar-upload-btn').addEventListener('click', () => avatarUploadInput.click());
avatarUploadInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    const speakerId = getCurrentSpeakerId();
    reader.onload = ev => compressImage(ev.target.result, file.type, src => setSpeakerAvatar(speakerId, src), 128);
    reader.readAsDataURL(file);
    e.target.value = '';
});
document.getElementById('avatar-remove-btn').addEventListener('click', removeSpeakerAvatar);
speakerSelect.addEventListener('change',    () => { loadSpeakerSettings(); updateSpeakerChips(); });
bubbleColorInput.addEventListener('input',  () => updateSpeakerColor('bubble'));
textColorInput.addEventListener('input',    () => updateSpeakerColor('text'));
nameColorInput.addEventListener('input',    () => updateSpeakerColor('name'));
messageInput.addEventListener('keydown',    e => {
    // Shift+Enter는 줄바꿈, 한글 조합 중 Enter는 무시
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    sendMessage();
});
messageInput.addEventListener('input',      autoResizeInput);
messageInput.addEventListener('paste',      handlePaste);

// ── 모바일 패널 드로어 ────────────────────────────
const ctrlPane      = document.querySelector('.ctrl-pane');
const panelOverlay  = document.getElementById('panel-overlay');

function openPanel() {
    ctrlPane.classList.add('open');
    panelOverlay.classList.add('show');
    document.body.style.overflow = 'hidden';
}
function closePanel() {
    ctrlPane.classList.remove('open');
    panelOverlay.classList.remove('show');
    document.body.style.overflow = '';
}

document.getElementById('panel-toggle-btn').addEventListener('click', openPanel);
document.getElementById('panel-close-btn').addEventListener('click', closePanel);
panelOverlay.addEventListener('click', closePanel);

// ── 초기화 ────────────────────────────────────────
initLogTabs();
updateDynamicStyles();
applyCssVariables();
updateSpeakerDropdown();
syncEmptyState();

// ── 웰컴 모달 ─────────────────────────────────────
(function () {
    const STORAGE_KEY = 'chatBackupIntroDismissed';
    const overlay     = document.getElementById('welcome-overlay');
    const closeBtn    = document.getElementById('welcome-close-btn');
    const startBtn    = document.getElementById('welcome-start-btn');
    const noShowCheck = document.getElementById('welcome-no-show-check');

    function closeModal() {
        if (noShowCheck.checked) {
            localStorage.setItem(STORAGE_KEY, '1');
        }
        overlay.classList.remove('show');
    }

    if (!localStorage.getItem(STORAGE_KEY)) {
        overlay.classList.add('show');
    }

    startBtn.addEventListener('click', closeModal);
    closeBtn.addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeModal();
    });
})();
