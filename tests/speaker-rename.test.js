// 발화자 이름 변경 시 이미 표시된 메시지의 이름도 바뀌는지 (말풍선·댓글·트윗)
module.exports = async ({ app, check }) => {
    const { ev } = app;
    await app.load();

    const rename = (id, name) => ev(`speakerSelect.value = '${id}'; speakerSelect.dispatchEvent(new Event('change'));
        newNameInput.value = ${JSON.stringify(name)}; document.getElementById('change-name-btn').click()`);
    const names = sel => ev(`[...messagesContainer.querySelectorAll(${JSON.stringify(sel)})].map(e => e.textContent)`);
    const tab = type => ev(`document.querySelector('.log-tab[data-type="${type}"]').click()`);

    // 발화자: 0 = 나, 1 = 상대방 A, 2 = 상대방 B
    await ev(`createSpeaker('상대방 B'); updateDynamicStyles(); applyCssVariables(); updateSpeakerDropdown();
        (() => { const [me, a, b] = speakers;
            addMessageToDOM(a, '1'); addMessageToDOM(a, '2'); addMessageToDOM(me, '3');
            addMessageToDOM(b, '4'); addMessageToDOM(a, '5', { locked: true }); })()`);

    await rename(1, '철수');
    const bubble = await names('.header-name');
    check('말풍선: 기존 헤더 이름 변경', JSON.stringify(bubble) === JSON.stringify(['철수', '상대방 B', '철수']), bubble.join(','));
    check('말풍선: 자물쇠 아이콘 유지', await ev(`!!messagesContainer.querySelectorAll('.header-for-speaker-1')[1].querySelector('.header-lock')`));
    await rename(0, '김나');
    check('말풍선: 나의 이름 변경은 다른 헤더에 영향 없음', JSON.stringify(await names('.header-name')) === JSON.stringify(bubble));
    await ev(`addMessageToDOM(speakers[1], '6'); rebuildMessageHeaders()`);
    check('말풍선: 새 메시지·헤더 재구성도 새 이름', (await names('.header-name')).every(n => n === '철수' || n === '상대방 B'));

    await tab('band_comment');
    await rename(1, '영희');
    const comment = await names('.speaker-1 .comment-name');
    check('댓글: 이름 변경', comment.length === 4 && comment.every(n => n === '영희'), comment.join(','));
    check('댓글: 다른 발화자는 그대로', JSON.stringify(await names('.speaker-2 .comment-name')) === '["상대방 B"]');
    check('댓글: 자물쇠 아이콘 유지', await ev(`messagesContainer.querySelectorAll('.speaker-1 .comment-name .header-lock').length`) === 1);

    await tab('twitter_mention');
    await rename(2, '민수');
    check('트윗: 이름 변경', JSON.stringify(await names('.speaker-2 .tweet-name')) === '["민수"]');
    check('트윗: 다른 발화자는 그대로', (await names('.speaker-1 .tweet-name')).every(n => n === '영희'));
    check('트윗: 자물쇠 아이콘 유지', await ev(`messagesContainer.querySelectorAll('.speaker-1 .tweet-lock').length`) === 1);

    await tab('kakao');
    const back = await names('.header-name');
    check('말풍선으로 돌아와도 최신 이름', back.includes('영희') && back.includes('민수') && !back.includes('철수'), back.join(','));
    check('드롭다운 이름', await ev(`[...speakerSelect.options].map(o => o.text).join(',')`) === '김나,영희,민수');
};
