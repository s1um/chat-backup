// 내보내기: 백업 HTML 생성·복사·저장, PNG 저장

// ── HTML 생성 ─────────────────────────────────────
function buildBackupHtml() {
    const msgs = messagesContainer.querySelectorAll('.message, .system-message, .message-header');
    let html = '';
    msgs.forEach(m => {
        const clone = m.cloneNode(true);
        clone.querySelectorAll('.msg-actions').forEach(a => a.remove());
        const dataAttrs = [...m.attributes]
            .filter(a => a.name.startsWith('data-'))
            .map(a => ` ${a.name}="${a.value.replace(/"/g, '&quot;')}"`)
            .join('');
        html += `<div class="${[...m.classList].join(' ')}"${dataAttrs}>${clone.innerHTML}</div>\n`;
    });

    const fixedStaticCss = `
            .backup-body { font-family: 'Malgun Gothic', Arial, sans-serif; background-color: #f0f2f5; display: flex; justify-content: center; padding: 20px; }
            .chat-container { width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 8px; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1); overflow: hidden; display: flex; flex-direction: column; min-height: 400px; }
            .messages { flex-grow: 1; padding: 10px; display: flex; flex-direction: column; }
            .message { margin: 2px 0; padding: 10px 15px; border-radius: 18px; max-width: 70%; word-wrap: break-word; line-height: 1.4; position: relative; white-space: pre-wrap; }
            .message-header { font-size: 12px; font-weight: bold; display: flex; align-items: center; gap: 5px; }
            .header-avatar { width: 16px; height: 16px; border-radius: 50%; object-fit: cover; flex-shrink: 0; display: block; }
            .header-lock { display: flex; align-items: center; color: #9ca3af; flex-shrink: 0; }
            .system-message { text-align: center; color: #6c757d; font-size: 12px; margin: 10px 0; }
            .msg-img-wrap { line-height: 0; }
            .msg-image { max-width: min(220px, 100%); max-height: 300px; border-radius: 18px; display: block; cursor: pointer; }
            .message:has(.msg-image) { padding: 0; background: transparent; }
            .messages.comment-mode { gap: 0; }
            .messages.comment-mode .message { display: flex; align-items: flex-start; align-self: stretch !important; gap: 10px; max-width: 100%; padding: 10px 2px; margin: 0; border-radius: 0; border-bottom: 1px solid rgba(0,0,0,0.08); background: none !important; }
            .messages.comment-mode .message:last-child { border-bottom: none; }
            .comment-avatar { width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; background: #e5e7eb; overflow: hidden; }
            .comment-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .comment-body { flex: 1; min-width: 0; }
            .comment-name { display: flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 700; color: #111827; margin-bottom: 3px; }
            .messages.comment-mode .msg-text { color: #111827 !important; }
            .messages.tweet-mode { gap: 0; }
            .messages.tweet-mode .message { display: flex; align-items: flex-start; align-self: stretch !important; gap: 11px; max-width: 100% !important; padding: 11px 4px 8px; margin: 0; border-radius: 0; background: none !important; position: relative; white-space: normal; }
            .messages.tweet-mode .message:not(:last-child) { border-bottom: 1px solid rgba(0,0,0,0.08); }
            .messages.tweet-mode .message::before { content: ''; position: absolute; left: 23px; top: 0; bottom: 0; width: 2px; background: rgba(0,0,0,0.12); }
            .messages.tweet-mode .message:first-child::before { top: 52px; }
            .messages.tweet-mode .message:last-child::before { bottom: auto; height: 11px; }
            .messages.tweet-mode .message:first-child:last-child::before { display: none; }
            .tweet-avatar { width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; background: #e5e7eb; overflow: hidden; position: relative; z-index: 1; }
            .tweet-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .tweet-body { flex: 1; min-width: 0; }
            .tweet-head { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; font-size: 14px; line-height: 1.3; margin-bottom: 2px; }
            .tweet-name { font-weight: 700; color: #0f1419; }
            .tweet-lock { display: inline-flex; color: #536471; }
            .tweet-meta { font-weight: 400; color: #536471; }
            .message.hide-handle .tweet-handle, .message.hide-handle .tweet-sep { display: none; }
            .messages.tweet-mode .msg-text { color: #0f1419 !important; font-size: 14px; line-height: 1.5; white-space: pre-wrap; }
            .tweet-actions { display: flex; align-items: center; justify-content: space-between; max-width: 440px; margin-top: 10px; color: #536471; }
            .tweet-act { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: #536471; }
            .tweet-act svg { width: 17px; height: 17px; display: block; }
            .tweet-count { font-size: 12.5px; color: #536471; }`;

    const isComment = messagesContainer.classList.contains('comment-mode');
    const isTweet   = messagesContainer.classList.contains('tweet-mode');
    const modeClass = isComment ? ' comment-mode' : isTweet ? ' tweet-mode' : '';
    let speakerCss = '';
    for (const s of speakers) {
        speakerCss += `
                    .speaker-${s.id} .comment-avatar,
                    .speaker-${s.id} .tweet-avatar { background-color: ${s.color}; }`;
        if (s.id === 0) {
            speakerCss += `
                    .speaker-0 { align-self: flex-end; background-color: ${s.color}; color: ${s.text_color || '#ffffff'}; }
                    .speaker-0.is-last-message { border-bottom-right-radius: 2px; margin-bottom: 5px; }`;
        } else {
            speakerCss += `
                    .speaker-${s.id} { align-self: flex-start; background-color: ${s.color}; color: ${s.text_color || '#050505'}; }
                    .header-for-speaker-${s.id} { align-self: flex-start; color: ${s.name_color || '#536471'}; margin-left: 5px; margin-top: 2px; margin-bottom: 5px; }
                    .speaker-${s.id}.is-last-message { border-bottom-left-radius: 2px; margin-bottom: 0px; }`;
        }
    }

    return `<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <title>[FIJELL] DM 백업</title>
    <style>
${fixedStaticCss}
${speakerCss}
    </style>
</head>
<body class="backup-body">
    <div class="chat-container">
        <div class="messages${modeClass}">
${html}
        </div>
    </div>
</body>
</html>`;
}

// ── HTML 복사 ─────────────────────────────────────
function copyMessagesAsHtml() {
    navigator.clipboard.writeText(buildBackupHtml())
        .then(() => showToast('HTML 복사 완료!'))
        .catch(() => showToast('복사 실패 — 브라우저 설정을 확인해주세요.'));
}

// ── HTML 파일로 저장 ──────────────────────────────
function exportHtmlFile() {
    if (!messagesContainer.querySelector('.message')) {
        showToast('저장할 메시지가 없습니다.'); return;
    }
    const blob = new Blob([buildBackupHtml()], { type: 'text/html' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `DM_백업_${new Date().toISOString().slice(0, 10)}.html`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    showToast('HTML 파일 저장 완료!');
}

// ── PNG 저장 ──────────────────────────────────────
function exportPng() {
    if (!messagesContainer.querySelector('.message')) {
        showToast('저장할 메시지가 없습니다.'); return;
    }
    showLoading('이미지 생성 중...');
    setTimeout(() => {
        html2canvas(messagesContainer, {
            backgroundColor: '#ffffff',
            scale: 2,
            useCORS: true,
            logging: false,
            removeContainer: true
        }).then(canvas => {
            hideLoading();
            const link = document.createElement('a');
            link.download = `DM_백업_${new Date().toISOString().slice(0, 10)}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
            showToast('PNG 저장 완료!');
        }).catch(err => {
            hideLoading();
            console.error(err);
            showToast('PNG 저장 실패 — 콘솔을 확인해주세요.');
        });
    }, 60);
}
