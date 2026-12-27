# AccessLens

웹 접근성 오류를 화면에서 찾고, 수정 뒤 같은 요소에 어떤 문제가 남았는지 비교하는 도구입니다. Chrome 사이드 패널과 숙소 상세 화면을 활용한 웹 데모가 같은 검사 엔진을 사용합니다.

[웹 데모](https://starzzangna.github.io/access-lens/) · [확장 프로그램 ZIP](https://starzzangna.github.io/access-lens/AccessLens.zip) · [확장 검사용 예제](https://starzzangna.github.io/access-lens/sample.html)

[설계 결정](docs/architecture.md) · [검증 범위](docs/verification.md) · [모바일 화면](docs/view-390.png)

![숙소 사진의 대체 텍스트 오류와 해당 요소 강조](docs/view-1440.png)

## 1분 시연

1. 웹 데모를 열면 예제 화면의 실제 DOM에서 오류 4건을 찾습니다. 사진의 대체 텍스트, 관심 숙소 버튼의 이름, 위치 안내의 명도 대비, 펼침 버튼의 ARIA 값을 확인합니다.
2. 명도 대비 항목에서 측정값과 기준을 확인한 후 **예제 수정**을 누릅니다. **결과 비교**에서 해소 1건과 유지 3건을 확인합니다.
3. **포커스 순서**를 켜고 Tab 키로 다섯 요소를 순서대로 이동합니다. **수동 검토**에서 직접 확인한 항목만 체크합니다.
4. **수정 후**로 전환해서 자동 오류가 0건이 되는지 확인합니다. 판정 보류 항목은 별도로 검토합니다. **보고서 내보내기**에서 HTML 또는 JSON을 선택합니다.

예제의 숙소와 가격은 시연용입니다. 예제 수정은 미리 정의한 마크업과 스타일을 적용한 후 다시 검사합니다. 확장 프로그램은 실제 사이트의 소스 코드를 자동으로 수정하지 않습니다.

## Chrome 확장 프로그램 사용

**1.0.1 업데이트** · 아이콘을 눌러도 검사 권한 안내가 반복되던 문제를 수정했습니다. 기존 1.0.0 사용자는 기존 설치 폴더를 새 빌드로 갱신한 뒤 `chrome://extensions`에서 AccessLens 카드의 **새로고침**을 누르세요. 설치 버전이 1.0.1인지 확인한 후 검사할 탭으로 돌아가 아이콘을 누르세요. ZIP을 사용하는 경우 압축을 푼 파일로 기존 설치 폴더를 갱신합니다.

1. 빌드 결과인 `extension` 폴더를 준비합니다. 설치용 ZIP을 받았다면 압축을 풀고 manifest.json이 바로 보이는 폴더를 사용합니다.
2. 데스크톱 Chrome 116 이상에서 `chrome://extensions`를 열고 개발자 모드를 켭니다. **압축해제된 확장 프로그램을 로드합니다**를 선택해 해당 폴더를 지정합니다.
3. 처음 사용할 때는 위의 **확장 검사용 예제**를 새 탭에서 여세요. 웹 데모의 바깥 화면을 검사하면 내부 예제의 오류 4건은 포함되지 않습니다. 검사할 HTTP 또는 HTTPS 페이지에서 AccessLens 확장 아이콘을 누른 뒤 사이드 패널에서 **검사 시작**을 선택합니다. 같은 주소를 새 탭에서 열거나 다른 출처로 이동한 경우, 해당 탭에서 아이콘을 다시 누르고 **다시 시도**를 선택하세요.
4. 결과를 선택해 위치와 수정 예시를 확인합니다. 같은 탭에서 직접 수정 후 **다시 검사**를 누릅니다. 같은 주소 경로에서는 처음 결과와 비교하며 필요하면 현재 결과로 기준을 바꿀 수 있습니다. 탭을 옮기기 전에 필요한 보고서를 저장하세요.

## 개발 환경

Node.js 24와 pnpm 11.25.0에서 확인했습니다. 별도의 환경 변수, 서버 계정, 외부 API 키는 필요하지 않습니다.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --no-shell
pnpm verify
pnpm dev
```

- 개발 화면은 http://127.0.0.1:4250/ 에서 확인합니다.
- `pnpm build`는 웹 데모를 `dist`에, 확장 프로그램을 `extension`에 생성합니다. `pnpm preview`는 4251번 포트를 사용합니다. 검증할 때는 이 포트를 비워 주세요.
- `pnpm verify`는 Biome, TypeScript, 단위 테스트, 빌드, Chromium 테스트 순서로 실행합니다. 확장 프로그램은 별도 임시 프로필에서 브라우저 창을 띄우지 않고 검사합니다. 권한 회귀 테스트만 반복하려면 빌드 후 `pnpm test tests/extension.spec.ts --repeat-each=3`을 실행하세요.

## 배포

공개 데모를 다시 검증하려면 PowerShell에서 `$env:TEST_PAGES="1"`을 설정한 뒤 `pnpm test`를 실행하세요. 테스트가 끝나면 `Remove-Item Env:TEST_PAGES`로 환경 변수를 해제하세요. 공개 모드에서는 로컬 서버를 띄우지 않고 웹 테스트만 수행합니다.

main 브랜치에 변경을 올리면 GitHub Actions에서 의존성을 잠금 파일 기준으로 설치하고 검증합니다. 테스트를 통과한 빌드에 확장 프로그램 ZIP을 추가해 GitHub Pages로 배포합니다. 포크한 저장소에서는 Pages의 배포 소스를 GitHub Actions로 지정하세요.

## 설계와 한계

- React와 TypeScript 기반 패널은 검사 결과와 비교 상태를 관리합니다. 실제 문서 안에서 axe-core와 tabbable을 실행하며 DOM 노드를 패널로 복제하지 않습니다.
- [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)과 scripting으로 사용자가 선택한 탭의 최상위 문서를 검사합니다. [사이드 패널](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)에서 진행한 검사는 메모리에만 유지됩니다. 하위 프레임 내부, 닫힌 Shadow DOM과 브라우저 보호 페이지는 범위에서 제외합니다.
- 기준 주소에서 검색 매개변수와 해시를 제외합니다. 같은 경로에서 콘텐츠가 달라지는 서비스라면 화면 상태를 맞추고 비교 기준을 다시 지정하세요. 규칙과 선택자가 일치해야 같은 항목으로 분류합니다.
- 결과는 로컬에서 처리합니다. 보고서에는 제목, 주소 경로, 요소 선택자 등이 들어가므로 공유 전에 식별 정보가 있는지 확인하세요.
- 자동 검사로는 문맥에 맞는 설명이나 키보드 사용성을 모두 판정할 수 없습니다. 실제 키보드와 보조공학 기기로 주요 흐름을 확인하세요.

## 자료와 라이선스

의존성 고지는 [licenses](public/licenses)에 포함했습니다. 숙소 시연 사진은 StayFlow에서 사용한 [Unsplash 이미지](https://images.unsplash.com/photo-1540541338287-41700207dee6)를 사용했습니다. [Unsplash 이용 조건](https://unsplash.com/license)을 참고해 주세요.
