// 발화자: 색상·스타일, 칩, 드롭다운, 프로필 사진, 추가·이름 변경

// ── HSL → Hex 변환 (color input 호환) ───
function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => {
        const k = (n + h / 30) % 12;
        const val = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(val * 255).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
}

function getAutoColor(index) {
    const hue = Math.round((index * 137.5) % 360);
    return {
        bg:   hslToHex(hue, 30, 88),
        name: hslToHex(hue, 45, 38)
    };
}

// ── 동적 스타일 ───────────────────────────────────
function updateDynamicStyles() {
    let css = '';
    for (const s of speakers) {
        css += `.speaker-${s.id} .comment-avatar { background-color: var(--speaker-${s.id}-bubble); }\n`;
        if (s.id === 0) {
            css += `
                .speaker-${s.id} { align-self: ${s.align}; background-color: var(--speaker-${s.id}-bubble); color: var(--speaker-${s.id}-text); }
                .speaker-${s.id}.is-last-message { border-bottom-right-radius: 3px; margin-bottom: 4px; }
            `;
        } else {
            css += `
                .speaker-${s.id} { align-self: ${s.align}; background-color: var(--speaker-${s.id}-bubble); color: var(--speaker-${s.id}-text); }
                .speaker-${s.id}.is-last-message { border-bottom-left-radius: 3px; margin-bottom: 0; }
                .header-for-speaker-${s.id} {
                    align-self: ${s.align};
                    color: var(--speaker-${s.id}-name);
                    font-size: 10px; font-weight: 600;
                    margin-left: 3px; margin-top: 2px; margin-bottom: 3px; letter-spacing: 0.2px;
                }
            `;
        }
    }
    dynamicStyleTag.innerHTML = css;
}

function applyCssVariables() {
    for (const s of speakers) {
        document.documentElement.style.setProperty(`--speaker-${s.id}-bubble`, s.color);
        document.documentElement.style.setProperty(`--speaker-${s.id}-text`, s.text_color || (s.id === 0 ? '#ffffff' : '#111827'));
        if (s.name_color) document.documentElement.style.setProperty(`--speaker-${s.id}-name`, s.name_color);
    }
}

// ── 발화자 칩 ─────────────────────────────────────
function updateSpeakerChips() {
    speakerChipList.innerHTML = '';
    const activeId = getCurrentSpeakerId();
    speakers.forEach(s => {
        const chip = document.createElement('div');
        chip.className = 'speaker-chip' + (s.id === activeId ? ' active' : '');
        chip.dataset.id = s.id;

        const dot = document.createElement('div');
        dot.className = 'chip-dot';
        if (s.avatar) {
            dot.style.backgroundImage = `url("${s.avatar}")`;
            dot.style.backgroundSize = 'cover';
            dot.style.backgroundPosition = 'center';
        } else {
            dot.style.background = s.color;
        }

        const name = document.createElement('div');
        name.className = 'chip-name';
        name.textContent = s.name;

        const tag = document.createElement('div');
        tag.className = 'chip-tag';
        tag.textContent = s.id === 0 ? '나' : '상대';

        chip.append(dot, name, tag);

        if (currentLogType === 'twitter_mention') {
            const handleToggle = document.createElement('button');
            const handleOn = s.show_handle !== false;
            handleToggle.className = 'chip-handle-toggle' + (handleOn ? '' : ' hidden');
            handleToggle.title = handleOn ? '아이디 숨기기' : '아이디 표시';
            handleToggle.textContent = '@';
            handleToggle.addEventListener('click', e => {
                e.stopPropagation();
                toggleSpeakerHandle(s.id);
            });
            chip.append(handleToggle);
        }

        if (s.id !== 0) {
            const toggle = document.createElement('button');
            toggle.className = 'chip-name-toggle' + (s.show_name ? '' : ' hidden');
            toggle.title = s.show_name ? '이름 숨기기' : '이름 표시';
            toggle.innerHTML = s.show_name
                ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
                : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
            toggle.addEventListener('click', e => {
                e.stopPropagation();
                toggleSpeakerName(s.id);
            });

            const del = document.createElement('button');
            del.className = 'chip-del';
            del.title = '발화자 삭제';
            del.textContent = '×';
            del.addEventListener('click', e => {
                e.stopPropagation();
                deleteSpeaker(s.id);
            });
            chip.append(toggle, del);
        }

        chip.addEventListener('click', () => {
            speakerSelect.value = s.id;
            loadSpeakerSettings();
            updateSpeakerChips();
        });
        speakerChipList.appendChild(chip);
    });
}

function toggleSpeakerName(id) {
    const s = speakers.find(s => s.id === id);
    if (!s) return;
    s.show_name = !s.show_name;
    updateSpeakerChips();
    rebuildMessageHeaders();
}

function toggleSpeakerHandle(id) {
    const s = speakers.find(s => s.id === id);
    if (!s) return;
    const msgs = [...messagesContainer.querySelectorAll(`.message.speaker-${id}`)];
    if (msgs.length) {
        const anyShown = msgs.some(el => !el.classList.contains('hide-handle'));
        s.show_handle = !anyShown;
    } else {
        s.show_handle = s.show_handle === false;
    }
    msgs.forEach(el => el.classList.toggle('hide-handle', s.show_handle === false));
    updateSpeakerChips();
}

function deleteSpeaker(id) {
    speakers = speakers.filter(s => s.id !== id);
    document.documentElement.style.removeProperty(`--speaker-${id}-bubble`);
    document.documentElement.style.removeProperty(`--speaker-${id}-text`);
    document.documentElement.style.removeProperty(`--speaker-${id}-name`);
    updateDynamicStyles();
    applyCssVariables();
    if (getCurrentSpeakerId() === id) speakerSelect.value = speakers[0].id;
    updateSpeakerDropdown();
    showToast('발화자가 삭제되었습니다.');
}

// ── 드롭다운 ─────────────────────────────────────
function updateSpeakerDropdown() {
    const prevId = getCurrentSpeakerId();
    speakerSelect.innerHTML = '';
    speakers.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id; opt.textContent = s.name;
        speakerSelect.appendChild(opt);
    });
    if (speakers.find(s => s.id === prevId)) speakerSelect.value = prevId;
    loadSpeakerSettings();
    updateSpeakerChips();
}

function loadSpeakerSettings() {
    const id = getCurrentSpeakerId();
    const s  = speakers.find(s => s.id === id);
    if (!s) return;
    newNameInput.value     = s.name;
    bubbleColorInput.value = s.color;
    textColorInput.value   = s.text_color || (s.id === 0 ? '#ffffff' : '#111827');
    if (s.id === 0) {
        nameColorGroup.style.visibility = 'hidden';
    } else {
        nameColorGroup.style.visibility = 'visible';
        nameColorInput.value = s.name_color || '#6b7280';
    }
    updateAvatarPreview(s);
}

function updateAvatarPreview(s) {
    if (s.avatar) {
        avatarPreview.style.backgroundImage = `url("${s.avatar}")`;
        avatarPreview.style.backgroundColor = 'transparent';
    } else {
        avatarPreview.style.backgroundImage = 'none';
        avatarPreview.style.backgroundColor = s.color;
    }
}

// ── 프로필 사진 ───────────────────────────────────
function setSpeakerAvatar(id, dataUrl) {
    const s = speakers.find(s => s.id === id);
    if (!s) return;
    s.avatar = dataUrl;
    updateAvatarPreview(s);
    updateSpeakerChips();
    refreshAvatarDisplays(id);
}

function removeSpeakerAvatar() {
    const id = getCurrentSpeakerId();
    const s  = speakers.find(s => s.id === id);
    if (!s || !s.avatar) return;
    s.avatar = null;
    updateAvatarPreview(s);
    updateSpeakerChips();
    refreshAvatarDisplays(id);
    showToast('프로필 사진이 제거되었습니다.');
}

function refreshAvatarDisplays(id) {
    const s = speakers.find(s => s.id === id);
    if (!s) return;

    messagesContainer.querySelectorAll(`.header-for-speaker-${id}`).forEach(hdr => {
        let img = hdr.querySelector('.header-avatar');
        if (s.avatar) {
            if (!img) {
                img = document.createElement('img');
                img.className = 'header-avatar';
                img.alt = '';
                hdr.prepend(img);
            }
            img.src = s.avatar;
        } else if (img) {
            img.remove();
        }
    });

    messagesContainer.querySelectorAll(`.speaker-${id} .comment-avatar`).forEach(av => {
        let img = av.querySelector('img');
        if (s.avatar) {
            if (!img) {
                img = document.createElement('img');
                img.alt = '';
                av.appendChild(img);
            }
            img.src = s.avatar;
        } else if (img) {
            img.remove();
        }
    });
}

// 이미 화면에 그려진 메시지의 이름 표시(말풍선 헤더·댓글·트윗)를 현재 이름으로 갱신
function refreshNameDisplays(id) {
    const s = speakers.find(s => s.id === id);
    if (!s) return;
    messagesContainer.querySelectorAll(
        `.header-for-speaker-${id} .header-name, .speaker-${id} .comment-name > span:first-child, .speaker-${id} .tweet-name`
    ).forEach(el => { el.textContent = s.name; });
}

function updateSpeakerColor(type) {
    const id = getCurrentSpeakerId();
    const s  = speakers.find(s => s.id === id);
    if (!s) return;
    if (type === 'bubble') {
        s.color = bubbleColorInput.value;
        document.documentElement.style.setProperty(`--speaker-${id}-bubble`, s.color);
        updateSpeakerChips();
    } else if (type === 'text') {
        s.text_color = textColorInput.value;
        document.documentElement.style.setProperty(`--speaker-${id}-text`, s.text_color);
    } else if (type === 'name' && s.id !== 0) {
        s.name_color = nameColorInput.value;
        document.documentElement.style.setProperty(`--speaker-${id}-name`, s.name_color);
    }
}

function getCurrentSpeakerId() { return parseInt(speakerSelect.value, 10); }

// ── 발화자 추가 ───────────────────────────────────
function createSpeaker(name) {
    const newId  = nextSpeakerId++;
    const colors = getAutoColor(newId);
    const newS   = { id: newId, name, color: colors.bg, align: 'flex-start', name_color: colors.name, text_color: '#111827', show_name: true, avatar: null };
    speakers.push(newS);
    return newS;
}

function addSpeaker() {
    const newS = createSpeaker(`상대방 ${speakers.length}`);
    const newId = newS.id;
    updateDynamicStyles(); applyCssVariables();
    updateSpeakerDropdown();
    speakerSelect.value = newId;
    loadSpeakerSettings(); updateSpeakerChips();
    messageInput.focus();
    showToast(`"${newS.name}" 발화자가 추가되었습니다.`);
}

// ── 이름 변경 ─────────────────────────────────────
function changeSpeakerName() {
    const id   = getCurrentSpeakerId();
    const name = newNameInput.value.trim();
    if (!name) { showToast('새 이름을 입력해주세요.'); return; }
    const s = speakers.find(s => s.id === id);
    if (s) {
        s.name = name;
        refreshNameDisplays(id);
        updateSpeakerDropdown();
        speakerSelect.value = id;
        updateSpeakerChips();
        messageInput.focus();
        showToast(`이름이 "${name}"으로 변경되었습니다.`);
    }
}
