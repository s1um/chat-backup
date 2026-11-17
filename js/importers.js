// 불러오기: 백업 HTML, 카카오톡 txt, 트위터 DM(direct-messages.js)

// ── 백업 파일 불러오기 ────────────────────────────
function loadBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(e.target.result, 'text/html');

        const msgEls = doc.querySelectorAll('.messages > *');
        if (!msgEls.length) {
            showToast('메시지를 찾을 수 없습니다. 올바른 백업 파일인지 확인해주세요.');
            return;
        }

        messagesContainer.classList.toggle('comment-mode', !!doc.querySelector('.messages.comment-mode'));
        messagesContainer.classList.toggle('tweet-mode', !!doc.querySelector('.messages.tweet-mode'));

        Array.from(messagesContainer.children).forEach(el => {
            if (el.id !== 'empty-state') messagesContainer.removeChild(el);
        });

        const styleEls = doc.querySelectorAll('style');
        styleEls.forEach(style => {
            const text = style.textContent;
            const bgRe = /\.speaker-(\d+)\s*\{[^}]*background-color:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/g;
            let m;
            while ((m = bgRe.exec(text)) !== null) {
                document.documentElement.style.setProperty(`--speaker-${m[1]}-bubble`, m[2]);
            }
            const nameRe = /\.header-for-speaker-(\d+)\s*\{[^}]*color:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/g;
            while ((m = nameRe.exec(text)) !== null) {
                document.documentElement.style.setProperty(`--speaker-${m[1]}-name`, m[2]);
            }
        });

        msgEls.forEach(el => {
            const clone = el.cloneNode(true);
            clone.querySelectorAll('.msg-actions').forEach(a => a.remove());
            messagesContainer.appendChild(clone);
        });

        messagesContainer.querySelectorAll('.message').forEach(msgEl => {
            const imgEl  = msgEl.querySelector('img.msg-image, .msg-img-wrap img');
            if (imgEl) {
                imgEl.classList.add('msg-image');
                imgEl.addEventListener('click', () => openLightbox(imgEl.src));
                attachMessageActions(msgEl, null);
            } else {
                const textEl = msgEl.querySelector('.msg-text') || msgEl.querySelector('div:not(.msg-actions)') || msgEl.firstElementChild;
                if (textEl) {
                    textEl.classList.add('msg-text');
                    attachMessageActions(msgEl, textEl);
                }
            }
        });

        syncEmptyState();
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
        showToast(`백업 파일을 불러왔습니다. (메시지 ${messagesContainer.querySelectorAll('.message').length}개)`);
    };
    reader.readAsText(file, 'UTF-8');
}

// ── 카카오톡 내보내기 txt 불러오기 ─────────────────
// 로그 속 이름으로 발화자를 자동 등록한 뒤 기존 메시지 뒤에 이어 붙인다.
function loadKakaoTxtFile(file) {
    if (!file) return;
    showLoading('카카오톡 대화 불러오는 중...');
    const reader = new FileReader();
    reader.onerror = function() {
        hideLoading();
        showToast('파일을 읽지 못했습니다.');
    };
    reader.onload = function(e) {
        const lines  = e.target.result.replace(/^\uFEFF/, '').split(/\r?\n/);
        // \uB0A0\uC9DC \uAD6C\uBD84\uC120 \uD45C\uC2DC\uAC00 \uAEBC\uC838 \uC788\uC73C\uBA74 divider \uD56D\uBAA9\uC740 \uC81C\uC678
        const showDividers = document.getElementById('import-divider-check').checked;
        const parsed = parseKakaoLines(lines).filter(p => showDividers || !p.divider);
        if (!parsed.some(p => p.speakerName)) {
            hideLoading();
            showToast('대화를 찾을 수 없습니다. 카카오톡에서 내보낸 txt 파일인지 확인해주세요.');
            return;
        }

        // 제목 줄 "OOO 님과 카카오톡 대화"의 OOO = 상대방
        const titleLine = lines.map(l => l.trim()).find(Boolean) || '';
        const partner   = titleLine.match(LOG_TYPES.kakao.titleRe)?.[1].trim() ?? null;
        const names     = [...new Set(parsed.filter(p => p.speakerName).map(p => p.speakerName))];
        const isKnown   = n => speakers.some(s => s.name === n);

        // 나(발화자 0): 로그에 아직 없으면, 상대방이 아닌 미등록 이름이 하나뿐일 때 그 이름으로 지정
        const me = speakers.find(s => s.id === 0);
        if (me && !names.includes(me.name)) {
            const candidates = names.filter(n => n !== partner && !isKnown(n));
            if (candidates.length === 1) me.name = candidates[0];
        }

        // 나머지 미등록 이름: 메시지가 없는 기본 이름(상대방 A 등) 발화자를 먼저 재사용, 없으면 새로 추가
        const added = [];
        names.filter(n => !isKnown(n)).forEach(n => {
            const reusable = speakers.find(s =>
                s.id !== 0 && /^상대방 /.test(s.name) && !names.includes(s.name) &&
                !messagesContainer.querySelector(`.message.speaker-${s.id}`));
            if (reusable) reusable.name = n;
            else          createSpeaker(n);
            added.push(n);
        });

        updateDynamicStyles(); applyCssVariables();
        updateSpeakerDropdown();

        // 카카오톡 탭으로 전환 (다른 표시 형식이었다면 기존 메시지도 말풍선으로 다시 그림)
        document.querySelector('.log-tab[data-type="kakao"]').click();

        appendParsedEntries(parsed, '카카오톡', p => speakers.find(s => s.name === p.speakerName),
            added.length ? `, 발화자 추가: ${added.join(', ')}` : '');
    };
    reader.readAsText(file, 'UTF-8');
}

// 긴 대화도 화면이 멈추지 않도록 나눠서 추가하며 진행 상황 표시
function appendParsedEntries(parsed, label, findSpeaker, note) {
    const CHUNK = 200;
    let count = 0, idx = 0;
    function addChunk() {
        const end = Math.min(idx + CHUNK, parsed.length);
        for (; idx < end; idx++) {
            const entry = parsed[idx];
            if (entry.divider) { addSystemMessageToDOM(entry.divider); continue; }
            const s = findSpeaker(entry);
            if (s) { addMessageToDOM(s, entry.text); count++; }
        }
        if (idx < parsed.length) {
            loadingText.textContent = `${label} 대화 불러오는 중... (${idx} / ${parsed.length})`;
            setTimeout(addChunk, 0);
            return;
        }
        syncEmptyState();
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
        hideLoading();
        showToast(`${label} 대화를 불러왔습니다. (메시지 ${count}개${note})`);
    }
    setTimeout(addChunk, 0);
}

// ── 트위터 아카이브 direct-messages.js 불러오기 ─────
// 첨부 미디어의 t.co 링크는 지우고 표시 문구로 대체, 일반 링크는 원래 주소로 복원
function cleanDmText(msg) {
    let text = msg.text;
    let hasMedia = msg.mediaUrls.length > 0;
    msg.urls.forEach(u => {
        const isMedia = u.expanded.includes('/messages/media/');
        if (isMedia) hasMedia = true;
        text = text.split(u.url).join(isMedia ? '' : u.expanded);
    });
    text = text.replace(/&(lt|gt|amp);/g, (_, e) => ({ lt: '<', gt: '>', amp: '&' })[e]).trim();
    if (!hasMedia) return text;
    const mediaUrl = msg.mediaUrls[0] ?? '';
    const label = mediaUrl.includes('/dm_gif/') ? '[GIF]' : mediaUrl.includes('/dm_video/') ? '[동영상]' : '[사진]';
    return text ? `${label}\n${text}` : label;
}

// 파일은 코드로 실행하지 않고 앞의 대입문만 떼어 JSON으로 읽는다.
// 긴 대화는 같은 conversationId로 쪼개져 저장되므로 합친 뒤 시간순으로 정렬한다.
function parseTwitterDmFile(raw) {
    const data = JSON.parse(raw.replace(/^\uFEFF/, '').replace(/^\s*window\.YTD\.direct_messages\.part\d+\s*=\s*/, ''));
    const byId = new Map();
    data.forEach(({ dmConversation: c }) => {
        if (!byId.has(c.conversationId)) {
            byId.set(c.conversationId, { id: c.conversationId, participants: [...new Set(c.conversationId.split('-'))], messages: [] });
        }
        const conv = byId.get(c.conversationId);
        c.messages.forEach(({ messageCreate: m }) => {
            if (m) conv.messages.push({ id: m.id, senderId: m.senderId, createdAt: m.createdAt, text: cleanDmText(m) });
        });
    });
    const byTime = (a, b) => a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1
                           : a.id.length - b.id.length || (a.id < b.id ? -1 : 1);
    const convs = [...byId.values()].filter(c => c.messages.length);
    convs.forEach(c => {
        c.messages.sort(byTime);
        c.searchText = (c.id + '\n' + c.messages.map(m => m.text).join('\n')).toLowerCase();
    });
    const lastTime = c => c.messages[c.messages.length - 1].createdAt;
    return convs.sort((a, b) => lastTime(b).localeCompare(lastTime(a)));
}

// 파일에 내 ID가 따로 없어서 모든 대화에 공통으로 나오는 ID를 나로 본다. (대화가 하나뿐이면 판별 불가 → null)
function detectDmSelfId(convs) {
    const common = convs.reduce((ids, c) => ids.filter(id => c.participants.includes(id)), convs[0].participants);
    return common.length === 1 ? common[0] : null;
}

function formatDmDate(iso) {
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

// 대화 → [{ senderId, text } | { divider }] (날짜는 createdAt의 UTC가 아닌 로컬 시간 기준)
function buildDmEntries(conv, showDividers) {
    const entries = [];
    let lastDay = null;
    conv.messages.forEach(m => {
        const d = new Date(m.createdAt);
        const day = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
        if (showDividers && day !== lastDay) entries.push({ divider: day });
        lastDay = day;
        entries.push({ senderId: m.senderId, text: m.text });
    });
    return entries;
}

const dmPickerOverlay = document.getElementById('dm-picker-overlay');
const dmPickerList    = document.getElementById('dm-picker-list');
const dmPickerSearch  = document.getElementById('dm-picker-search');
const dmPickerConfirm = document.getElementById('dm-picker-confirm-btn');
const dmSelfRow       = document.getElementById('dm-self-row');
const dmSelfSelect    = document.getElementById('dm-self-select');
const dmNameRow       = document.getElementById('dm-name-row');
const dmPartnerName   = document.getElementById('dm-partner-name');
let dmPicker = null; // { convs, selfId, selected }

function currentDmSelfId() { return dmPicker.selfId ?? dmSelfSelect.value; }

function renderDmPickerList() {
    const query = dmPickerSearch.value.trim().toLowerCase();
    const selfId = currentDmSelfId();
    const convs = dmPicker.convs.filter(c => c.searchText.includes(query));
    dmPickerList.replaceChildren(...convs.map(conv => {
        const partnerId = conv.participants.find(id => id !== selfId);
        const first = conv.messages[0], last = conv.messages[conv.messages.length - 1];
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'dm-picker-item';
        item.classList.toggle('selected', conv === dmPicker.selected);
        [['title', partnerId ? `ID ${partnerId}` : '나와의 대화'],
         ['meta', `메시지 ${conv.messages.length}개 · ${formatDmDate(first.createdAt)} ~ ${formatDmDate(last.createdAt)}`],
         ['preview', last.text]].forEach(([part, text]) => {
            const el = document.createElement('div');
            el.className = `dm-picker-item-${part}`;
            el.textContent = text;
            item.appendChild(el);
        });
        item.addEventListener('click', () => { dmPicker.selected = conv; renderDmPickerList(); });
        return item;
    }));
    if (!convs.length) {
        const empty = document.createElement('div');
        empty.className = 'dm-picker-empty';
        empty.textContent = '일치하는 대화가 없습니다.';
        dmPickerList.appendChild(empty);
    }
    const selected = dmPicker.selected;
    dmNameRow.hidden = !!selected && selected.participants.length === 1;
    dmPickerConfirm.disabled = !selected;
    dmPickerConfirm.textContent = selected ? `메시지 ${selected.messages.length}개 불러오기` : '대화를 선택해주세요';
}

function openDmPicker(convs) {
    const selfId = detectDmSelfId(convs);
    dmPicker = { convs, selfId, selected: convs.length === 1 ? convs[0] : null };
    document.getElementById('dm-picker-sub').textContent = `대화 ${convs.length}개 · 최근 대화순`;
    dmSelfRow.hidden = selfId !== null;
    dmSelfSelect.replaceChildren(...(selfId === null ? convs[0].participants : []).map(id => new Option(id, id)));
    dmPickerSearch.value = '';
    dmPartnerName.value = '';
    renderDmPickerList();
    dmPickerOverlay.classList.add('show');
}

function closeDmPicker() {
    dmPicker = null;
    dmPickerList.replaceChildren();
    dmPickerOverlay.classList.remove('show');
}

// 이름이 같은 발화자 → 메시지 없는 기본 발화자(상대방 A 등) → 새 발화자 순으로 상대방을 정한다.
function resolveDmPartner(name, partnerId) {
    const known = name && speakers.find(s => s.id !== 0 && s.name === name);
    if (known) return known;
    const reusable = speakers.find(s =>
        s.id !== 0 && /^상대방 /.test(s.name) &&
        !messagesContainer.querySelector(`.message.speaker-${s.id}`));
    if (reusable) {
        if (name) reusable.name = name;
        return reusable;
    }
    return createSpeaker(name || `상대방 ${partnerId.slice(-4)}`);
}

function importSelectedDmConversation() {
    const conv = dmPicker.selected;
    const selfId = currentDmSelfId();
    const name = dmPartnerName.value.trim();
    const me = speakers.find(s => s.id === 0);
    const partnerId = conv.participants.find(id => id !== selfId);
    if (partnerId && name === me.name) {
        showToast('상대방 이름은 내 이름과 다르게 입력해주세요.');
        return;
    }
    const partner = partnerId ? resolveDmPartner(name, partnerId) : null;

    updateDynamicStyles(); applyCssVariables();
    updateSpeakerDropdown();
    document.querySelector('.log-tab[data-type="twitter"]').click();

    const showDividers = document.getElementById('import-divider-check').checked;
    closeDmPicker();
    showLoading('트위터 DM 대화 불러오는 중...');
    appendParsedEntries(buildDmEntries(conv, showDividers), '트위터 DM',
        e => e.senderId === selfId ? me : partner,
        partner ? `, 상대방: ${partner.name}` : '');
}

function loadTwitterDmFile(file) {
    if (!file) return;
    showLoading('트위터 DM 파일 읽는 중...');
    const reader = new FileReader();
    reader.onerror = function() {
        hideLoading();
        showToast('파일을 읽지 못했습니다.');
    };
    reader.onload = function(e) {
        let convs = [];
        try {
            convs = parseTwitterDmFile(e.target.result);
        } catch (err) {
            console.error(err);
        }
        hideLoading();
        if (!convs.length) {
            showToast('대화를 찾을 수 없습니다. 트위터 아카이브의 direct-messages.js 파일인지 확인해주세요.');
            return;
        }
        openDmPicker(convs);
    };
    reader.readAsText(file, 'UTF-8');
}
