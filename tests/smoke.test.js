// 기본 동작 점검: 웰컴 모달, 메시지 전송, 이미지·프로필 사진, 모바일 드로어, HTML 백업 저장·불러오기, PNG 저장
const fs = require('fs');
const path = require('path');

// 2×2 빨간 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');

module.exports = async ({ app, check }) => {
    const { ev, until, sleep, upload } = app;
    const png = path.join(app.tmp, 'red.png');
    fs.writeFileSync(png, PNG);
    const welcomeOpen = `document.getElementById('welcome-overlay').classList.contains('show')`;
    const toast = `document.getElementById('toast').textContent`;

    // 웰컴 모달: 처음엔 보이고, "다시 보지 않기" 후엔 안 보임
    await app.load({ keepWelcome: true });
    check('웰컴: 첫 방문에 표시', await ev(welcomeOpen));
    await ev(`document.getElementById('welcome-no-show-check').checked = true; document.getElementById('welcome-start-btn').click()`);
    check('웰컴: 시작하기로 닫힘', !(await ev(welcomeOpen)));
    await app.load({ keepWelcome: true });
    check('웰컴: 다시 보지 않기 유지', !(await ev(welcomeOpen)));
    await ev(`localStorage.clear()`);

    // 메시지 전송 (Enter)
    await app.load();
    await ev(`messageInput.value = '안녕하세요'; messageInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    check('전송: Enter로 메시지 추가', await ev(`document.querySelector('#messages-container .message.speaker-0 .msg-text')?.textContent`) === '안녕하세요');
    check('전송: 입력창 비움', await ev(`messageInput.value`) === '');

    // 이미지 첨부 → 라이트박스
    await upload('#img-upload-input', png);
    check('이미지: 첨부', await until(`!!document.querySelector('#messages-container img.msg-image')`, 10000));
    await ev(`document.querySelector('#messages-container img.msg-image').click()`);
    check('이미지: 클릭하면 크게 보기', await ev(`document.getElementById('img-lightbox').classList.contains('show')`));
    await ev(`document.getElementById('img-lightbox').click()`);
    check('이미지: 다시 클릭하면 닫힘', !(await ev(`document.getElementById('img-lightbox').classList.contains('show')`)));

    // 프로필 사진 (상대방 A)
    await ev(`speakerSelect.value = '1'; speakerSelect.dispatchEvent(new Event('change')); addMessageToDOM(speakers[1], '상대 메시지')`);
    await upload('#avatar-upload-input', png);
    check('프로필 사진: 설정', await until(`!!speakers[1].avatar`, 10000));
    check('프로필 사진: 기존 헤더에 반영', await until(`!!document.querySelector('.header-for-speaker-1 .header-avatar')`, 3000));
    await ev(`document.getElementById('avatar-remove-btn').click()`);
    check('프로필 사진: 제거', await ev(`!speakers[1].avatar && !document.querySelector('.header-for-speaker-1 .header-avatar')`));

    // 모바일 패널 드로어
    await ev(`document.getElementById('panel-toggle-btn').click()`);
    check('드로어: 열기', await ev(`document.querySelector('.ctrl-pane').classList.contains('open')`));
    await ev(`document.getElementById('panel-overlay').click()`);
    check('드로어: 바깥 클릭으로 닫기', !(await ev(`document.querySelector('.ctrl-pane').classList.contains('open')`)));

    // HTML 저장: 다운로드 대신 링크 클릭을 가로채서 확인
    await ev(`window.__downloads = []; HTMLAnchorElement.prototype.click = function () { window.__downloads.push(this.download); }`);
    await ev(`exportHtmlFile()`);
    check('HTML 저장: 파일 다운로드', (await ev(`window.__downloads[0] || ''`)).endsWith('.html'));
    const backup = await ev(`buildBackupHtml()`);
    check('HTML 저장: 메시지·이미지 포함', backup.includes('안녕하세요') && backup.includes('상대 메시지') && backup.includes('data:image/'));

    // PNG 저장 (html2canvas는 CDN에서 불러옴)
    if (await ev(`typeof html2canvas === 'function'`)) {
        await ev(`exportPng()`);
        await until(`window.__downloads.length >= 2`, 30000);
        check('PNG 저장: 이미지 생성', (await ev(`window.__downloads[1] || ''`)).endsWith('.png'), await ev(toast));
    } else {
        check('PNG 저장: html2canvas 불러오기 (인터넷 연결 필요)', false);
    }

    // HTML 백업 불러오기: 저장한 내용 그대로 복원
    const backupFile = path.join(app.tmp, 'backup.html');
    fs.writeFileSync(backupFile, backup);
    await app.load();
    await upload('#load-backup-input', backupFile);
    await until(`document.querySelectorAll('#messages-container .message').length >= 3`, 10000);
    const restored = await ev(`[...document.querySelectorAll('#messages-container .message')].map(m => m.querySelector('img') ? '[img]' : m.querySelector('.msg-text').textContent)`);
    check('백업 불러오기: 메시지 복원', JSON.stringify(restored) === JSON.stringify(['안녕하세요', '[img]', '상대 메시지']), JSON.stringify(restored));
    check('백업 불러오기: 안내 문구', (await ev(toast)).startsWith('백업 파일을 불러왔습니다. (메시지 3개'), await ev(toast));
    await sleep(100);
};
