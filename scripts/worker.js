// 아이콘 클릭에서 임시 탭 접근 권한을 받은 직후 같은 창에 패널을 엽니다.
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {
    console.error("AccessLens 패널을 열 수 없습니다. 일반 웹페이지에서 다시 시도해 주세요.");
  });
});

// 이전 버전의 자동 열기 설정이 남아 있으면 클릭 이벤트가 전달되지 않습니다.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
