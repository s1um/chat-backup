// 붙여넣기 로그 파서 (로그 종류별)

// ── 로그 파싱 (로그 종류별) ───────────────────────
// 카카오톡 로그 → [{ speakerName, text } | { divider }]
// 날짜 구분선(--- 2026년 10월 14일 수요일 ---)은 divider 항목으로, 내보내기 파일 머리말은 건너뜀
// 모바일 내보내기 형식("2026년 9월 22일 오후 11:36, 이름 : 메시지")도 지원
function parseKakaoLines(lines) {
    const { regex: re, dividerRe, titleRe, savedRe, mobileRe, mobileDividerRe, mobileSystemRe } = LOG_TYPES.kakao;
    const WEEKDAYS = '일월화수목금토';
    const results = [];
    let lastEntry = null;
    let mobile = false;   // 모바일 형식 줄을 한 번 보면 PC 형식 검사는 끔 (본문 속 "(11/18 19:00 ~" 같은 줄 오인 방지)
    lines.forEach(line => {
        const t = line.trim(); if (!t) return;
        const d = t.match(dividerRe);
        if (d) { results.push({ divider: d[1].trim() }); lastEntry = null; return; }
        if (!lastEntry && (titleRe.test(t) || savedRe.test(t))) return;

        // 모바일: 날짜 줄 → PC와 같은 "2026년 9월 22일 월요일" 구분선으로
        const md = t.match(mobileDividerRe);
        if (md) {
            const [, y, mo, da] = md.map(Number);
            const wd = WEEKDAYS[new Date(y, mo - 1, da).getDay()];
            results.push({ divider: `${y}년 ${mo}월 ${da}일 ${wd}요일` });
            lastEntry = null; return;
        }
        // 모바일: 메시지 줄 (PC 정규식이 날짜를 이름으로 잘못 잡으므로 먼저 검사)
        const mm = t.match(mobileRe);
        if (mm) { mobile = true; lastEntry = { speakerName: mm[1].trim(), text: (mm[2] ?? '').trim() }; results.push(lastEntry); return; }
        // 모바일: 입장·퇴장 등 시스템 메시지는 건너뜀
        if (mobileSystemRe.test(t)) { lastEntry = null; return; }

        const m = mobile ? null : t.match(re);
        if (m) { lastEntry = { speakerName: m[1].trim(), text: m[3].trim() }; results.push(lastEntry); }
        else if (lastEntry) { lastEntry.text = lastEntry.text ? lastEntry.text + '\n' + t : t; }
    });
    return results;
}

// 트위터 DM: 탭 구분 형식(이름\t메시지) 또는 타임스탬프마다 다음 발화자로 전환하는 형식
function parseTwitterLines(lines, { speakers, currentSpeakerId }) {
    const results = [];
    const { regexTab: reTab, timeRe } = LOG_TYPES.twitter;
    const fallbackName = speakers.find(s => s.id === currentSpeakerId)?.name ?? null;

    const ring        = speakers.map(s => s.name);
    // 현재 선택된 발화자부터 파싱 시작 (첫 타임스탬프 블록 = 선택된 발화자)
    let ringIdx       = Math.max(0, ring.indexOf(fallbackName));
    let currentSpeaker = fallbackName ?? ring[0];
    let pendingMsgs   = [];
    let expectName    = true;

    const selfName  = speakers.find(s => s.id === 0)?.name ?? fallbackName;
    const otherName = speakers.find(s => s.id !== 0)?.name ?? fallbackName;

    const flushMsgs = () => {
        const name = currentSpeaker ?? fallbackName;
        if (name) pendingMsgs.forEach(text => {
            if (text.trim()) results.push({ speakerName: name, text: text.trim() });
        });
        pendingMsgs = [];
    };

    let lastWasTime = false;

    lines.forEach(line => {
        const t = line.trim(); if (!t) return;

        const m = t.match(reTab);
        if (m) { flushMsgs(); results.push({ speakerName: m[1].trim(), text: m[2].trim() }); lastWasTime = false; return; }

        if (timeRe.test(t)) {
            flushMsgs();
            // 트위터 복사 시 타임스탬프가 연속 두 줄로 중복되므로, 연속된 타임스탬프는 하나의 전환으로만 처리
            if (!lastWasTime) {
                const beforeSpeaker = currentSpeaker;

                if (speakers.length === 2 && otherName) {
                    // 나 외 등록된 상대방이 1명뿐인 경우: 타임스탬프마다 나 ↔ 상대방으로 확실히 전환
                    currentSpeaker = (beforeSpeaker === selfName) ? otherName : selfName;
                    ringIdx = ring.indexOf(currentSpeaker);
                } else {
                    ringIdx = (ringIdx + 1) % Math.max(ring.length, 1);
                    currentSpeaker = ring[ringIdx] ?? fallbackName;
                    // 순환으로 화자가 안 바뀌는 경우(화자 1명만 등록 등) 나 ↔ 상대방으로 강제 전환
                    if (currentSpeaker === beforeSpeaker) {
                        currentSpeaker = (beforeSpeaker === selfName) ? (otherName ?? fallbackName) : (selfName ?? fallbackName);
                        ringIdx = ring.indexOf(currentSpeaker);
                        if (ringIdx === -1) ringIdx = 0;
                    }
                }
                expectName = true;
            }
            lastWasTime = true;
            return;
        }

        lastWasTime = false;

        if (expectName) {
            expectName = false;
            const matched = speakers.find(s => s.name === t);
            if (matched) {
                currentSpeaker = t;
                ringIdx = ring.indexOf(t);
                return;
            }
        }

        pendingMsgs.push(t);
    });
    flushMsgs();

    return results;
}

// 트위터 멘션: 닉네임 → @아이디 → · → 시간 → 내용 → (반응 수)
function parseTwitterMentionLines(lines) {
    const results = [];
    // 닉네임 → @아이디 → · → 시간 → 내용 → (반응 수)
    const raw = lines.map(l => l.trim()).filter(l => l.length > 0);
    const handleRe = /^@[A-Za-z0-9_]{1,20}(\s*·.*)?$/;
    const timeRe = /^(\d{4}년\s*)?(\d{1,2}월\s*\d{1,2}일|\d+초|\d+분|\d+시간|\d+일|\d+주|어제|그저께|오전\s*\d{1,2}:\d{2}|오후\s*\d{1,2}:\d{2}|\d{1,2}:\d{2}|[A-Za-z]{3}\s+\d{1,2}(,\s*\d{4})?)$/;
    const uiSkip = new Set(['답글', '리트윗', '재게시', '인용', '마음에 들어요', '좋아요', '더 보기', '번역', '번역하기', '게시물 번역', '북마크', '공유하기', '팔로우', '팔로잉', '모든 활동 보기', '참여도 보기']);
    const countRe = /^[\d][\d.,]*\s*(천|만|억|K|M|B)?$/i;
    // 이름 줄과 @아이디 줄 사이에 낄 수 있는 배지 (값: 잠긴 계정 여부)
    const NAME_BADGE = { '인증됨': false, 'Verified account': false, '잠긴 계정': true, '보호된 계정': true, 'Protected account': true };

    const isHandle = s => handleRe.test(s);
    const nameStart = hi => {
        let ni = hi - 1;
        while (ni > 0 && Object.prototype.hasOwnProperty.call(NAME_BADGE, raw[ni])) ni--;
        return ni;
    };

    const handleIdx = [];
    raw.forEach((s, i) => { if (i > 0 && isHandle(s)) handleIdx.push(i); });

    handleIdx.forEach((hi, k) => {
        const ni = nameStart(hi);
        const name = raw[ni];
        if (!name || isHandle(name) || timeRe.test(name)) return;

        let locked = false;
        for (let x = ni + 1; x < hi; x++) {
            if (NAME_BADGE[raw[x]]) locked = true;
        }

        // @아이디 [· 시간] 분리
        const parts = raw[hi].split(/\s*·\s*/);
        let handle = parts[0].trim();
        let time   = parts.slice(1).join(' · ').trim();

        // @아이디 다음의 · / 시간 줄 건너뛰기
        let j = hi + 1;
        while (j < raw.length) {
            const s = raw[j].replace(/^[·•]\s*/, '').trim();
            if (s === '') { j++; continue; }
            if (!time && timeRe.test(s)) { time = s; j++; continue; }
            if (time && timeRe.test(s)) { j++; continue; }
            break;
        }

        const end = (k + 1 < handleIdx.length) ? nameStart(handleIdx[k + 1]) : raw.length;

        const contentLines = [];
        const stats = [];
        for (let x = j; x < end; x++) {
            const s = raw[x];
            if (uiSkip.has(s)) continue;
            if (countRe.test(s)) { stats.push(s.replace(/\s+/g, '')); continue; }
            if (/조회/.test(s)) {
                const m = s.match(/[\d.,]+\s*(천|만|억|K|M|B)?/i);
                if (m) stats.push(m[0].replace(/\s+/g, ''));
                continue;
            }
            contentLines.push(s);
        }

        const text = contentLines.join('\n').trim();
        if (text) results.push({ speakerName: name, text, handle, time, stats: stats.slice(0, 4), locked });
    });

    return results;
}

// 밴드 댓글: 이름 → (한 줄 건너뜀) → 내용, 날짜 줄로 댓글 구분
function parseBandCommentLines(lines) {
    const results = [];
    const UI_SKIP = new Set(['표정짓기', '답글쓰기', '댓글 수정', '댓글']);
    const isDateLine = t => /^\d{1,2}월\s+\d{1,2}일\s+(오전|오후)\s+\d{1,2}:\d{2}/.test(t)
        || /^\d+\s*(분|시간)\s*전$/.test(t)
        || /^지금\s*막$/.test(t);
    const isUISkip = t => UI_SKIP.has(t) || /^멤버/.test(t);

    let state = 0;
    let currentName = null;
    let contentLines = [];

    const flushContent = () => {
        if (currentName && contentLines.length > 0) {
            const rawText = contentLines.join('\n');
            const locked  = /^비밀\s*댓글/.test(rawText);
            const text    = locked ? rawText.replace(/^비밀\s*댓글[:\s]*/, '').trim() : rawText;
            results.push({ speakerName: currentName, text, locked });
        }
        currentName = null;
        contentLines = [];
    };

    for (const line of lines) {
        const t = line.trim();
        if (!t) continue;

        if (isDateLine(t)) {
            if (state === 2) flushContent();
            state = 3;
            continue;
        }

        if (isUISkip(t)) continue;

        if (state === 3) state = 0;

        if (state === 0)      { currentName = t; state = 1; }
        else if (state === 1) { state = 2; }
        else if (state === 2) { contentLines.push(t); }
    }
    if (state === 2) flushContent();

    return results;
}

// 네이버 채팅: 상대방은 (프로필 이미지) → 이름 → 내용, 나는 내용만
function parseNaverLines(lines, { speakers }) {
    const results = [];
    // 상대방: (프로필 이미지) → 이름 → 내용 / 나: 내용만
    // 빈 줄·시간·날짜 줄로 메시지 블록을 구분
    const { timeRe, dateRe } = LOG_TYPES.naver;
    const selfName = speakers.find(s => s.id === 0)?.name;

    const blocks = [];
    let block = null;
    const closeBlock = () => { if (block && block.lines.length) blocks.push(block); block = null; };

    for (const line of lines) {
        const t = line.trim();
        if (!t || timeRe.test(t) || dateRe.test(t)) { closeBlock(); continue; }
        if (t === '프로필 이미지') { closeBlock(); block = { profile: true, lines: [] }; continue; }
        if (!block) block = { profile: false, lines: [] };
        block.lines.push(t);
    }
    closeBlock();

    blocks.forEach((b, i) => {
        // 첫 블록은 프로필 이미지 없이 '이름 → 내용'으로 시작할 수 있음
        const hasName = b.profile || (i === 0 && b.lines.length >= 2);
        if (hasName) {
            const [name, ...rest] = b.lines;
            const text = rest.join('\n');
            if (text) results.push({ speakerName: name, text });
        } else if (selfName) {
            results.push({ speakerName: selfName, text: b.lines.join('\n') });
        }
    });

    return results;
}

// 네이버 댓글: (프로필 사진) → 이름 → 내용 → 날짜
function parseNaverCommentLines(lines) {
    const results = [];
    const { dateRe } = LOG_TYPES.naver_comment;
    const UI_SKIP = new Set(['작성자']);

    let skipping = false;   // '답글쓰기' ~ '프로필 사진' 사이는 무시
    let currentName = null;
    let contentLines = [];

    const flushContent = () => {
        if (currentName && contentLines.length > 0) {
            const rawText = contentLines.join('\n');
            const locked  = /^비밀\s*댓글/.test(rawText);
            const text    = locked ? rawText.replace(/^비밀\s*댓글(입니다)?[.:\s]*/, '').trim() : rawText;
            results.push({ speakerName: currentName, text, locked });
        }
        currentName = null;
        contentLines = [];
    };

    for (const line of lines) {
        const t = line.trim();
        if (!t) continue;

        if (t === '답글쓰기')   { flushContent(); skipping = true;  continue; }
        if (t === '프로필 사진') { skipping = false; continue; }
        if (skipping || UI_SKIP.has(t)) continue;

        if (dateRe.test(t)) { flushContent(); continue; }

        if (currentName === null) currentName = t;
        else                      contentLines.push(t);
    }
    flushContent();

    return results;
}

// 밴드 채팅: 이름(단독 줄) 또는 "yyyy.mm.dd hh:mm 이름" → 메시지 줄
function parseBandLines(lines, { speakers }) {
    const results = [];
    const { timeRe, dateLineRe } = LOG_TYPES.band;
    let pendingName = null;
    lines.forEach(line => {
        const t = line.trim(); if (!t) return;

        const dateMatch = t.match(dateLineRe);
        if (dateMatch) {
            pendingName = dateMatch[1].trim();
            return;
        }

        if (/^\d{1,2}:\d{2}$/.test(t)) return;

        if (pendingName === null) {
            const matched = speakers.find(s => s.name === t);
            if (matched) { pendingName = t; }
            return;
        }

        const rawMsgText = t.replace(timeRe, '').trim() || t;
        const locked = /^비밀\s*댓글/.test(rawMsgText);
        results.push({ speakerName: pendingName, text: locked ? '' : rawMsgText, locked });
        pendingName = null;
    });

    return results;
}

// 로그 종류 → 파서. 파서는 (lines, { speakers, currentSpeakerId }) → [{ speakerName, text, ... } | { divider }]
// 새 로그 종류를 추가할 때는 LOG_TYPES에 설정을, 여기에 파서 함수를 등록
const LOG_PARSERS = {
    kakao:           parseKakaoLines,
    twitter:         parseTwitterLines,
    twitter_mention: parseTwitterMentionLines,
    band:            parseBandLines,
    band_comment:    parseBandCommentLines,
    naver:           parseNaverLines,
    naver_comment:   parseNaverCommentLines,
};

function parsePastedLines(lines) {
    return LOG_PARSERS[currentLogType](lines, { speakers, currentSpeakerId: getCurrentSpeakerId() });
}

// ── 붙여넣기 ─────────────────────────────────────
function handlePaste(event) {
    event.preventDefault();
    const rawText = event.clipboardData.getData('text');
    const lines   = rawText.split('\n');
    const parsed  = parsePastedLines(lines);
    const missed  = new Set();

    if (parsed.length > 0) {
        parsed.forEach(({ speakerName, text, locked, handle, time, stats, divider }) => {
            if (divider) { addSystemMessageToDOM(divider); return; }
            const s = speakers.find(s => s.name === speakerName);
            if (s) { addMessageToDOM(s, text, { locked, handle, time, stats }); }
            else   { missed.add(speakerName); }
        });
        if (missed.size > 0) showToast(`미등록 발화자: ${[...missed].join(', ')}`);
    } else {
        const s = speakers.find(s => s.id === getCurrentSpeakerId());
        if (s && rawText.trim()) addMessageToDOM(s, rawText.trim());
    }

    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}
