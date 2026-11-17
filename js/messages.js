// 메시지: 로그 종류 탭, 말풍선·댓글·트윗 DOM 생성, 편집, 드래그, 전송, 이미지 압축

// ── 로그 종류 탭 ─────────────────────────────────
function initLogTabs() {
    document.querySelectorAll('.log-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.log-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentLogType = btn.dataset.type;
            updateLogHint();
            updateSpeakerChips();
        });
    });
    updateLogHint();
}
function currentRenderMode() {
    if (currentLogType === 'band_comment' ||
        currentLogType === 'naver_comment')   return 'comment';
    if (currentLogType === 'twitter_mention') return 'tweet';
    return 'bubble';
}
function updateLogHint() {
    logHint.innerHTML = LOG_TYPES[currentLogType].hint;
    const mode = currentRenderMode();
    const prev = messagesContainer.classList.contains('comment-mode') ? 'comment'
               : messagesContainer.classList.contains('tweet-mode')   ? 'tweet'
               : 'bubble';
    messagesContainer.classList.toggle('comment-mode', mode === 'comment');
    messagesContainer.classList.toggle('tweet-mode',   mode === 'tweet');
    if (prev !== mode) rebuildMessagesInCurrentMode();
}

// ── 전체 초기화 ──────────────────────────────────
function clearMessages() {
    if (!messagesContainer.querySelector('.message')) { showToast('삭제할 메시지가 없습니다.'); return; }
    if (!confirm('모든 메시지를 삭제할까요?')) return;
    Array.from(messagesContainer.children).forEach(el => {
        if (el.id !== 'empty-state') messagesContainer.removeChild(el);
    });
    syncEmptyState();
    showToast('모든 메시지가 초기화되었습니다.');
}

function syncEmptyState() {
    emptyState.style.display = messagesContainer.querySelector('.message') ? 'none' : 'flex';
}

// ── 메시지 DOM 생성 ───────────────────────────────
function isCommentMode() { return currentRenderMode() === 'comment'; }
function isTweetMode()   { return currentRenderMode() === 'tweet'; }

// ── 말풍선 ↔ 댓글 형식 전환 ───────────────────────
function extractMessagesData() {
    const data = [];
    messagesContainer.querySelectorAll('.message, .system-message').forEach(msgEl => {
        if (msgEl.classList.contains('system-message')) {
            data.push({ type: 'system', text: msgEl.textContent });
            return;
        }
        const sc = [...msgEl.classList].find(c => /^speaker-\d+$/.test(c));
        if (!sc) return;
        const speakerId = parseInt(sc.replace('speaker-', ''), 10);
        const locked  = msgEl.classList.contains('msg-locked');
        const tweet   = {
            handle: msgEl.dataset.handle || '',
            time:   msgEl.dataset.time   || '',
            stats:  msgEl.dataset.stats  ? msgEl.dataset.stats.split('|') : []
        };
        const imgEl   = msgEl.querySelector('img.msg-image');
        if (imgEl) {
            data.push({ speakerId, type: 'image', src: imgEl.src, locked, ...tweet });
        } else {
            const textEl = msgEl.querySelector('.msg-text');
            data.push({ speakerId, type: 'text', text: textEl ? textEl.textContent : '', locked, ...tweet });
        }
    });
    return data;
}

function rebuildMessagesInCurrentMode() {
    const data = extractMessagesData();
    if (!data.length) return;

    Array.from(messagesContainer.children).forEach(el => {
        if (el.id !== 'empty-state') messagesContainer.removeChild(el);
    });

    data.forEach(m => {
        if (m.type === 'system') { addSystemMessageToDOM(m.text); return; }
        const s = speakers.find(sp => sp.id === m.speakerId);
        if (!s) return;
        const opts = { locked: m.locked, handle: m.handle, time: m.time, stats: m.stats };
        if (m.type === 'image') addImageToDOM(s, m.src, opts);
        else                    addMessageToDOM(s, m.text, opts);
    });

    syncEmptyState();
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function addMessageToDOM(speaker, text, opts = {}) {
    const div = document.createElement('div');
    div.classList.add('message', `speaker-${speaker.id}`);
    if (opts.locked) div.classList.add('msg-locked');
    const content = document.createElement('div');
    content.className = 'msg-text';
    content.textContent = text;

    if (isCommentMode()) {
        div.appendChild(buildCommentAvatar(speaker));
        const body = document.createElement('div');
        body.className = 'comment-body';
        body.appendChild(buildCommentName(speaker, opts.locked));
        body.appendChild(content);
        div.appendChild(body);
        attachMessageActions(div, content);
        messagesContainer.appendChild(div);
        syncEmptyState();
        return content;
    }

    if (isTweetMode()) {
        if (opts.handle) div.dataset.handle = opts.handle;
        if (opts.time)   div.dataset.time   = opts.time;
        if (opts.stats && opts.stats.length) div.dataset.stats = opts.stats.join('|');
        if (speaker.show_handle === false) div.classList.add('hide-handle');
        div.appendChild(buildTweetAvatar(speaker));
        const body = document.createElement('div');
        body.className = 'tweet-body';
        body.appendChild(buildTweetHead(speaker, opts));
        body.appendChild(content);
        body.appendChild(buildTweetActions(opts));
        div.appendChild(body);
        attachMessageActions(div, content);
        messagesContainer.appendChild(div);
        syncEmptyState();
        return content;
    }

    const allMsgs = messagesContainer.getElementsByClassName('message');
    const lastMsg = allMsgs.length > 0 ? allMsgs[allMsgs.length - 1] : null;
    const lastEl  = messagesContainer.lastElementChild;
    // 날짜 구분선을 사이에 두면 같은 발화자라도 새 그룹으로 시작
    const isCont  = lastMsg && lastMsg.classList.contains(`speaker-${speaker.id}`)
                 && !(lastEl && lastEl.classList.contains('system-message'));

    if (isCont) {
        lastMsg.classList.remove('is-last-message');
        if (lastEl && lastEl.classList.contains('message-header')) messagesContainer.removeChild(lastEl);
    }

    div.classList.add('is-last-message');
    div.appendChild(content);
    attachMessageActions(div, content);
    messagesContainer.appendChild(div);

    if (speaker.id !== 0 && speaker.show_name !== false) {
        messagesContainer.appendChild(buildMessageHeader(speaker, isGroupLocked(div)));
    }

    syncEmptyState();
    return content;
}

// 날짜 구분선 등 가운데 정렬 안내 문구
function addSystemMessageToDOM(text) {
    const div = document.createElement('div');
    div.className = 'system-message';
    div.textContent = text;
    messagesContainer.appendChild(div);
    return div;
}

function isGroupLocked(startEl) {
    const sc = [...startEl.classList].find(c => /^speaker-\d+$/.test(c));
    let el = startEl;
    while (el && el.classList.contains(sc)) {
        if (el.classList.contains('msg-locked')) return true;
        el = el.previousElementSibling;
    }
    return false;
}

// ── 트위터 멘션(트윗) 빌더 ───────────────────────
const TWEET_ICONS = {
    reply:    '<path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.184-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"/>',
    retweet:  '<path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"/>',
    like:     '<path d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"/>',
    view:     '<path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4z"/>',
    bookmark: '<path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z"/>',
    share:    '<path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"/>'
};
function tweetIconSvg(name) {
    return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${TWEET_ICONS[name]}</svg>`;
}

function buildTweetAvatar(speaker) {
    const avatar = document.createElement('div');
    avatar.className = 'tweet-avatar';
    if (speaker.avatar) {
        const img = document.createElement('img');
        img.src = speaker.avatar;
        img.alt = '';
        avatar.appendChild(img);
    }
    return avatar;
}

function buildTweetHead(speaker, opts = {}) {
    const head = document.createElement('div');
    head.className = 'tweet-head';

    const nameEl = document.createElement('span');
    nameEl.className = 'tweet-name';
    nameEl.textContent = speaker.name;
    head.appendChild(nameEl);

    if (opts.locked) {
        const lock = document.createElement('span');
        lock.className = 'tweet-lock';
        lock.title = '잠긴 계정';
        lock.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.75c-2.9 0-5.25 2.35-5.25 5.25v2.5H5.5c-1.24 0-2.25 1.01-2.25 2.25v7.5c0 1.24 1.01 2.25 2.25 2.25h13c1.24 0 2.25-1.01 2.25-2.25v-7.5c0-1.24-1.01-2.25-2.25-2.25h-1.25v-2.5c0-2.9-2.35-5.25-5.25-5.25zm3.25 7.75h-6.5v-2.5c0-1.79 1.46-3.25 3.25-3.25s3.25 1.46 3.25 3.25v2.5z"/></svg>';
        head.appendChild(lock);
    }

    const handleText = opts.handle || '';
    const timeText   = opts.time   || '';
    if (handleText || timeText) {
        const meta = document.createElement('span');
        meta.className = 'tweet-meta';
        if (handleText) {
            const h = document.createElement('span');
            h.className = 'tweet-handle';
            h.textContent = handleText;
            meta.appendChild(h);
        }
        if (handleText && timeText) {
            const sep = document.createElement('span');
            sep.className = 'tweet-sep';
            sep.textContent = ' · ';
            meta.appendChild(sep);
        }
        if (timeText) {
            const d = document.createElement('span');
            d.className = 'tweet-date';
            d.textContent = timeText;
            meta.appendChild(d);
        }
        head.appendChild(meta);
    }
    return head;
}

function buildTweetActions(opts = {}) {
    const stats = Array.isArray(opts.stats) ? opts.stats.slice(0, 4) : [];
    // 맨 마지막 수치는 항상 조회수, 앞에서부터 답글 / 리트윗 / 좋아요
    let reply = '', retweet = '', like = '', view = '';
    if      (stats.length === 1) { [view] = stats; }
    else if (stats.length === 2) { [reply, view] = stats; }
    else if (stats.length === 3) { [reply, retweet, view] = stats; }
    else if (stats.length >= 4) { [reply, retweet, like, view] = stats; }

    const bar = document.createElement('div');
    bar.className = 'tweet-actions';
    const mk = (icon, count) => {
        const el = document.createElement('span');
        el.className = 'tweet-act';
        el.innerHTML = tweetIconSvg(icon) + (count ? `<span class="tweet-count">${count}</span>` : '');
        return el;
    };
    bar.append(
        mk('reply', reply),
        mk('retweet', retweet),
        mk('like', like),
        mk('view', view),
        mk('bookmark', ''),
        mk('share', '')
    );
    return bar;
}

function buildCommentAvatar(speaker) {
    const avatar = document.createElement('div');
    avatar.className = 'comment-avatar';
    if (speaker.avatar) {
        const img = document.createElement('img');
        img.src = speaker.avatar;
        img.alt = '';
        avatar.appendChild(img);
    }
    return avatar;
}

function buildCommentName(speaker, locked) {
    const nameEl = document.createElement('div');
    nameEl.className = 'comment-name';
    const nameText = document.createElement('span');
    nameText.textContent = speaker.name;
    nameEl.appendChild(nameText);
    if (locked) {
        const lockIcon = document.createElement('span');
        lockIcon.className = 'header-lock';
        lockIcon.title = '비밀 댓글';
        lockIcon.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
        nameEl.appendChild(lockIcon);
    }
    return nameEl;
}

function buildMessageHeader(speaker, locked) {
    const hdr = document.createElement('div');
    hdr.classList.add('message-header', `header-for-speaker-${speaker.id}`);
    if (speaker.avatar) {
        const img = document.createElement('img');
        img.className = 'header-avatar';
        img.src = speaker.avatar;
        img.alt = '';
        hdr.appendChild(img);
    }
    const nameSpan = document.createElement('span');
    nameSpan.className = 'header-name';
    nameSpan.textContent = speaker.name;
    hdr.appendChild(nameSpan);
    if (locked) {
        const lockIcon = document.createElement('span');
        lockIcon.className = 'header-lock';
        lockIcon.title = '비밀 댓글';
        lockIcon.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
        hdr.appendChild(lockIcon);
    }
    return hdr;
}

// ── 이미지 메시지 DOM 생성 ───────────────────────
function addImageToDOM(speaker, src, opts = {}) {
    const div = document.createElement('div');
    div.classList.add('message', `speaker-${speaker.id}`);

    const wrap = document.createElement('div');
    wrap.className = 'msg-img-wrap';
    const img = document.createElement('img');
    img.className = 'msg-image';
    img.src = src;
    img.alt = '이미지';
    img.addEventListener('click', () => openLightbox(src));
    wrap.appendChild(img);

    if (isCommentMode()) {
        div.appendChild(buildCommentAvatar(speaker));
        const body = document.createElement('div');
        body.className = 'comment-body';
        body.appendChild(buildCommentName(speaker));
        body.appendChild(wrap);
        div.appendChild(body);
        attachMessageActions(div, null);
        messagesContainer.appendChild(div);
        syncEmptyState();
        return;
    }

    if (isTweetMode()) {
        if (opts.handle) div.dataset.handle = opts.handle;
        if (opts.time)   div.dataset.time   = opts.time;
        if (opts.stats && opts.stats.length) div.dataset.stats = opts.stats.join('|');
        if (speaker.show_handle === false) div.classList.add('hide-handle');
        div.appendChild(buildTweetAvatar(speaker));
        const body = document.createElement('div');
        body.className = 'tweet-body';
        body.appendChild(buildTweetHead(speaker, opts));
        body.appendChild(wrap);
        body.appendChild(buildTweetActions(opts));
        div.appendChild(body);
        attachMessageActions(div, null);
        messagesContainer.appendChild(div);
        syncEmptyState();
        return;
    }

    const allMsgs = messagesContainer.getElementsByClassName('message');
    const lastMsg = allMsgs.length > 0 ? allMsgs[allMsgs.length - 1] : null;
    const lastEl  = messagesContainer.lastElementChild;
    // 날짜 구분선을 사이에 두면 같은 발화자라도 새 그룹으로 시작
    const isCont  = lastMsg && lastMsg.classList.contains(`speaker-${speaker.id}`)
                 && !(lastEl && lastEl.classList.contains('system-message'));

    if (isCont) {
        lastMsg.classList.remove('is-last-message');
        if (lastEl && lastEl.classList.contains('message-header')) messagesContainer.removeChild(lastEl);
    }

    div.classList.add('is-last-message');
    div.appendChild(wrap);
    attachMessageActions(div, null);
    messagesContainer.appendChild(div);

    if (speaker.id !== 0 && speaker.show_name !== false) {
        messagesContainer.appendChild(buildMessageHeader(speaker, isGroupLocked(div)));
    }

    syncEmptyState();
}

function openLightbox(src) {
    const lb  = document.getElementById('img-lightbox');
    const img = document.getElementById('img-lightbox-img');
    img.src = src;
    lb.classList.add('show');
}

// ── 메시지 편집 헬퍼 ─────────────────────────────
function attachMessageActions(msgEl, textEl) {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';

    const dragBtn = document.createElement('button');
    dragBtn.className = 'msg-btn msg-drag-btn';
    dragBtn.title = '드래그하여 순서 변경';
    dragBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="6" r="1.6"/><circle cx="16" cy="6" r="1.6"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/></svg>';

    const editBtn = document.createElement('button');
    editBtn.className = 'msg-btn msg-edit-btn';
    editBtn.title = '편집 (더블클릭)';
    editBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';

    const delBtn = document.createElement('button');
    delBtn.className = 'msg-btn msg-del-btn';
    delBtn.title = '삭제';
    delBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';

    actions.append(dragBtn, editBtn, delBtn);
    msgEl.prepend(actions);

    dragBtn.addEventListener('pointerdown', e => startMessageDrag(e, msgEl));

    if (textEl) {
        editBtn.addEventListener('click', e => { e.stopPropagation(); enableEdit(textEl); });
        textEl.addEventListener('dblclick', () => enableEdit(textEl));
    } else {
        editBtn.style.display = 'none';
    }
    delBtn.addEventListener('click', e => { e.stopPropagation(); deleteMessage(msgEl); });
}

function enableEdit(textEl) {
    if (textEl.contentEditable === 'true') return;
    const msgEl   = textEl.closest('.message');
    const original = textEl.textContent;

    textEl.contentEditable = 'true';
    msgEl.classList.add('editing');
    textEl.focus();

    const range = document.createRange();
    range.selectNodeContents(textEl);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    function commit() {
        textEl.contentEditable = 'false';
        msgEl.classList.remove('editing');
        textEl.textContent = textEl.innerText;
    }

    function cancel() {
        textEl.textContent = original;
        textEl.contentEditable = 'false';
        msgEl.classList.remove('editing');
    }

    textEl.addEventListener('keydown', function onKey(e) {
        if (e.key === 'Escape') {
            cancel();
            textEl.removeEventListener('keydown', onKey);
            textEl.removeEventListener('blur', onBlur);
        } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            commit();
            textEl.removeEventListener('keydown', onKey);
            textEl.removeEventListener('blur', onBlur);
        }
    });

    function onBlur() { commit(); }
    textEl.addEventListener('blur', onBlur, { once: true });
}

function deleteMessage(msgEl) {
    msgEl.remove();
    rebuildMessageHeaders();
    syncEmptyState();
    showToast('메시지가 삭제되었습니다.');
}

function rebuildMessageHeaders() {
    if (isCommentMode() || isTweetMode()) return;
    messagesContainer.querySelectorAll('.message-header').forEach(h => h.remove());
    const msgs = [...messagesContainer.querySelectorAll('.message')];
    msgs.forEach(m => m.classList.remove('is-last-message'));

    msgs.forEach((msg, i) => {
        const sc   = [...msg.classList].find(c => /^speaker-\d+$/.test(c));
        // 바로 다음 요소가 날짜 구분선이면 그룹이 끊긴 것으로 처리
        const next = msg.nextElementSibling?.classList.contains('system-message') ? null : msgs[i + 1];
        const nextSc = next ? [...next.classList].find(c => /^speaker-\d+$/.test(c)) : null;

        if (sc !== nextSc) {
            msg.classList.add('is-last-message');
            const sid = sc ? parseInt(sc.replace('speaker-', '')) : null;
            if (sid !== null && sid !== 0) {
                const sp = speakers.find(s => s.id === sid);
                if (sp && sp.show_name !== false) {
                    msg.after(buildMessageHeader(sp, isGroupLocked(msg)));
                }
            }
        }
    });
}

// ── 메시지 드래그 정렬 ────────────────────────────
let autoScrollSpeed = 0;
let autoScrollRAF   = null;

function startMessageDrag(e, msgEl) {
    if (typeof e.button === 'number' && e.button !== 0) return;
    if (msgEl.classList.contains('editing')) return;
    e.preventDefault();
    e.stopPropagation();

    // 헤더는 그룹(연속 발화자) 경계에 붙어있어 이동 중 위치가 꼬이므로 드래그 중엔 제거하고 완료 후 재생성
    messagesContainer.querySelectorAll('.message-header').forEach(h => h.remove());

    const pointerId = e.pointerId;
    try { msgEl.setPointerCapture(pointerId); } catch (_) {}
    msgEl.classList.add('dragging');
    messagesContainer.classList.add('drag-active');

    function reorder(clientY) {
        const others = [...messagesContainer.querySelectorAll('.message')].filter(m => m !== msgEl);
        let closest = null, closestDist = Infinity, after = false;
        others.forEach(el => {
            const rect = el.getBoundingClientRect();
            const mid  = rect.top + rect.height / 2;
            const dist = Math.abs(clientY - mid);
            if (dist < closestDist) { closestDist = dist; closest = el; after = clientY > mid; }
        });
        if (!closest) return;
        if (after) { if (closest.nextElementSibling !== msgEl) closest.after(msgEl); }
        else       { if (closest.previousElementSibling !== msgEl) closest.before(msgEl); }
    }

    function onMove(ev) {
        ev.preventDefault();
        updateAutoScroll(ev.clientY);
        reorder(ev.clientY);
    }

    function onUp() {
        try { msgEl.releasePointerCapture(pointerId); } catch (_) {}
        msgEl.classList.remove('dragging');
        messagesContainer.classList.remove('drag-active');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        stopAutoScroll();
        rebuildMessageHeaders();
        syncEmptyState();
    }

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
}

function updateAutoScroll(clientY) {
    const rect = messagesContainer.getBoundingClientRect();
    const edge = 50;
    if (clientY < rect.top + edge) {
        autoScrollSpeed = -Math.max(2, (rect.top + edge - clientY) / 3);
    } else if (clientY > rect.bottom - edge) {
        autoScrollSpeed = Math.max(2, (clientY - (rect.bottom - edge)) / 3);
    } else {
        autoScrollSpeed = 0;
    }
    if (autoScrollSpeed !== 0 && !autoScrollRAF) {
        const step = () => {
            if (autoScrollSpeed === 0) { autoScrollRAF = null; return; }
            messagesContainer.scrollTop += autoScrollSpeed;
            autoScrollRAF = requestAnimationFrame(step);
        };
        autoScrollRAF = requestAnimationFrame(step);
    }
}

function stopAutoScroll() {
    autoScrollSpeed = 0;
    if (autoScrollRAF) { cancelAnimationFrame(autoScrollRAF); autoScrollRAF = null; }
}

// ── 메시지 전송 ───────────────────────────────────
function sendMessage() {
    const text = messageInput.value.trim();
    if (!text) return;
    const s = speakers.find(s => s.id === getCurrentSpeakerId());
    if (!s) return;
    addMessageToDOM(s, text);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    messageInput.value = '';
    autoResizeInput();
    messageInput.focus();
}

// 입력 내용에 맞춰 높이 조절 (max-height 이후엔 스크롤)
function autoResizeInput() {
    messageInput.style.height = 'auto';
    const border = messageInput.offsetHeight - messageInput.clientHeight;
    messageInput.style.height = (messageInput.scrollHeight + border) + 'px';
}

// ── 이미지 축소·압축 (기본 긴 변 1024px, WebP) ──
// 백업 HTML에 base64로 들어가므로 용량을 줄인다. GIF는 애니메이션 유지를 위해 원본 사용.
function compressImage(dataUrl, mimeType, callback, maxSide = 1024) {
    const QUALITY  = 0.8;
    if (mimeType === 'image/gif') { callback(dataUrl); return; }

    const img = new Image();
    img.onload = () => {
        const scale  = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width  = Math.round(img.width  * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

        let out = canvas.toDataURL('image/webp', QUALITY);
        // WebP 미지원 브라우저는 PNG를 돌려주므로 JPEG로 대체 (투명 배경은 흰색으로)
        if (!out.startsWith('data:image/webp')) {
            const ctx = canvas.getContext('2d');
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            out = canvas.toDataURL('image/jpeg', QUALITY);
        }
        callback(out.length < dataUrl.length ? out : dataUrl);
    };
    img.onerror = () => callback(dataUrl);
    img.src = dataUrl;
}
