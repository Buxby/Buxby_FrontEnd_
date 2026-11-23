@AGENTS.md

# 버스비 (React Native / Expo)

웹 버전(React + Vite, `D:\Buxby_Frontend`, 기준 브랜치 `origin/develop`)을 Expo로 옮기는 중인 프로젝트다.
백엔드는 `D:\Buxby_Backend` (기준 `origin/main`, 운영 `https://buxby-backend.onrender.com`). 둘 다 읽기 전용 참고 자료다.
**원본 웹 레포는 읽기 전용 참고 자료로만 쓴다. 그쪽 파일은 수정하지 않는다.**

- Expo SDK 58 · React Native 0.88 · React 19.3 · Expo Router · **JavaScript (TS 아님, 원본과 동일)**
- 패키지는 항상 `npx expo install <pkg>` 로 설치 (SDK 호환 버전 자동 선택)
- 이 PC에서 npm 레지스트리 타임아웃이 잦다 → `-- --fetch-retries=5 --fetch-timeout=120000` 를 붙인다
- 작업을 마치기 전에 `npx expo lint` 와 `npx expo export --platform android --output-dir <임시 폴더>`(번들 확인)를 돌린다

## 이전 단계

| 단계 | 내용 | 상태 |
|---|---|---|
| 1 | Expo 뼈대, 라우팅, `lib/`·`api/`·`store/`·`data/` 이식, 디자인 토큰 | 완료 |
| 2 | 공통 컴포넌트 (`controls`, `display`, `layout`, `MinutesSheet`, `BrandLogos`) | 완료 (`/gallery`에서 확인) |
| 3 | 화면 이식 (`src/app/**` 의 Placeholder를 실제 화면으로) | 완료 (기기 실행 확인 전) |
| 4 | 카카오 지도 (`KakaoMap.jsx`, `lib/kakao.js`) — WebView + JS SDK 우선 | 완료 (기기 실행 확인 전) |
| 5 | 간편 로그인 (시스템 브라우저 + `buxby://` 딥링크) — 백엔드 PR #14로 머지·배포됨 | 완료 |
| 6 | 알람 (`AlarmWatcher.jsx` → 기기 로컬 알림 예약 + 앱이 켜져 있을 때 실시간 감시, `AlarmSync` 서버 동기화) | 완료 (기기 실행 확인 전) |
| — | 웹 최신 반영: 웹 `origin/develop` `cdce801`(11-23)까지 (PR #11~#15 + 서울·경기·인천 버스 혼잡도) | 완료 |

## 폴더 구조

```
src/
  app/          Expo Router 화면 (파일 = 경로). 화면 외 코드는 두지 않는다
  components/   공통 컴포넌트
  lib/          순수 로직 (원본에서 그대로 복사)
  api/          백엔드 호출 (client.js가 API_URL을 붙임)
  store/        전역 상태 (AppStateProvider: AsyncStorage에 저장)
  data/mock.js  예시 데이터 (원본 그대로)
  theme/tokens.js  디자인 토큰 (원본 styles/tokens.css)
  config.js     환경 변수 (EXPO_PUBLIC_*)
```

## 경로 대응표 (웹 react-router → Expo Router)

URL은 웹과 똑같이 유지해서 `navigate('/x')` 를 `router.push('/x')` 로 바로 바꿀 수 있게 했다.

| 웹 경로 | 원본 파일 (`src/pages/`) | Expo 파일 (`src/app/`) |
|---|---|---|
| `/` | auth/StartPage | `index.jsx` |
| `/login` · `/signup` · `/permissions` | auth/LoginPage · SignupPage · PermissionPage | `login.jsx` · `signup.jsx` · `permissions.jsx` |
| `/home` (탭) | home/HomePage (+ArrivalSheet) | `(tabs)/home.jsx` |
| `/schedule/destination` · `origin` · `route` | home/DestinationSearchPage · OriginSelectPage · RouteSelectPage | `schedule/*.jsx` |
| `/route` (탭) | route/RecommendRoutePage | `(tabs)/route.jsx` |
| `/route/detail` · `options` · `delay` · `missed` | route/RouteDetailPage · RouteOptionsPage · DelayPage · MissedBusPage | `route/*.jsx` |
| `/alarm` (탭) | alarm/PrepLearningPage | `(tabs)/alarm.jsx` |
| `/alarm/prep` · `settings` · `wake` · `depart` · `postponed` | alarm/PrepEditPage · AlarmSettingsPage · WakeAlarmPage · DepartAlarmPage · PostponedPage | `alarm/*.jsx` |
| `/chat` | chat/ChatPage | `chat.jsx` |
| `/more` (탭) | more/MorePage | `(tabs)/more.jsx` |
| `/more/ad-free` · `/more/permissions` | more/AdFreePage · PermissionSettingsPage | `more/*.jsx` |
| `/screens` | ScreensPage | `screens.jsx` |

- 웹의 `<BottomNav />` 는 `(tabs)/_layout.jsx` 의 Tabs가 대신한다. 화면에서 BottomNav를 그리지 않는다.
- 헤더는 모두 `headerShown: false`. 원본처럼 화면마다 TopBar 컴포넌트를 쓴다.

## 변환 규칙 (웹 → RN)

- 태그: `div/section/main/header/nav` → `View`, 글자는 반드시 `Text` 안에, `button`/클릭 요소 → `Pressable`, `input` → `TextInput`, 스크롤 영역 → `ScrollView`, 긴 목록 → `FlatList`
- 이벤트: `onClick` → `onPress`, `onChange(e => e.target.value)` → `onChangeText(text)`
- 스타일: `className` + CSS → 컴포넌트 파일 아래 `StyleSheet.create`. 값은 `theme/tokens.js` 에서 가져온다
  - `var(--text-primary)` → `colors.textPrimary`, `.t-title-s` → `typography.titleS`, `--radius-md` → `radius.md`, `--shadow-card` → `shadows.card`
  - RN은 flexbox만 있고 기본 방향이 `column`. `grid`·`position: fixed`·가상 선택자(`:hover`)·CSS 상속이 없다 (글자색은 Text마다 지정)
- 라우팅: `useNavigate()` → `router` (`expo-router`), `navigate(-1)` → `router.back()`, `navigate(p, { replace: true })` → `router.replace(p)`, `location.state` → `useLocalSearchParams()` 또는 전역 상태
- 아이콘: `lucide-react` → `lucide-react-native` (이름 같음). `color="var(--icon-brand)"` → `color={colors.iconBrand}`
- 안전 영역: 화면 최상단은 `react-native-safe-area-context` 의 `SafeAreaView` / `useSafeAreaInsets`
- 브라우저 API는 그대로 쓰지 않는다:
  - `localStorage` → 이미 AsyncStorage로 바꿈 (`store/AppStateProvider.jsx`)
  - `navigator.geolocation` → `expo-location`
  - `Notification` → `expo-notifications` (6단계)
  - `window.open(url)` → `Linking.openURL(url)`
  - `import.meta.env.VITE_*` → `config.js` (`process.env.EXPO_PUBLIC_*`)

## 공통 컴포넌트 사용법 (2단계, `src/components/`)

이름과 props는 웹과 같게 맞췄다. 웹 화면 코드를 옮길 때 달라지는 점만 적는다.

- **글자는 전부 `AppText`** (`components/AppText.jsx`)
  - `<p className="t-body-s c-secondary">` → `<AppText variant="bodyS" color="secondary">`
  - `<strong className="t-title-s">` 처럼 일부만 굵게: AppText 안에 AppText를 넣는다 (인라인으로 이어짐)
  - color를 안 주면 화면 기본색: 보통 `textPrimary`, `Screen bg="alarm"|"brand"` 안에서는 흰색 (CSS 상속 대신 `ForegroundContext`)
- **화면 틀** (`layout.jsx`)
  - `<Screen bg tab>`: 웹에서 `<BottomNav />`를 그리던 화면은 BottomNav를 지우고 `tab`을 준다 (아래 안전 영역을 탭 바가 처리)
  - `<Content gap style scroll>`: ScrollView. `style`은 안쪽 내용 상자에 적용. `scroll={false}`면 고정 레이아웃
  - `<Footer>`, `<Spacer />`, `<TopBar>`는 웹과 같음. TopBar `action`은 `{ label, onPress }`
  - `<BottomSheet open title onClose>`: RN Modal. 안드로이드 뒤로 가기로도 닫힌다
  - `IconButton`: 웹 `.icon-button`
  - `useGutter()`: 좌우 여백 (보통 24, 360px 미만 16)
- **이벤트 이름**: 모든 컴포넌트가 `onClick` 대신 `onPress` (Button, Chip, DayChip, ListRow, SettingRow, BusRow, NotificationCard, SocialLoginButton). Toggle·Checkbox는 웹처럼 `onChange(값)`
- **`className` → `style`**: 각 컴포넌트가 `style`을 받는다. `Card`는 `style`(안쪽: padding·gap·배경)과 `containerStyle`(바깥: margin·flex)을 따로 받는다 (iOS에서 그림자가 잘리지 않게)
- **Button**: `type="submit"`·`<form onSubmit>` 없음 → 버튼 `onPress`에서 제출 함수를 부른다. children이 문자열이면 글자 스타일이 입혀지고, 아이콘을 섞을 수 있다
- **InputField**: `onChange={(e) => set(e.target.value)}` → `onChangeText={set}`. `type`(email·password·tel·number·search)이 키보드 종류를 정한다. 나머지 props는 TextInput으로 넘어간다
- **칩 줄**: 웹 `<div className="chip-row chip-row--fill">` → `<ChipRow fill>`
- **분 입력**: `MinutesField`, `NumberBox`(숫자+'분' 상자), `MinutesSheet`
- **Toast**: Screen 바로 안쪽 맨 끝에 둔다 (화면 기준 absolute)
- `RouteStep`은 웹의 `<li>`였다 → 부모를 `<ol>` 대신 `<View>`로
- 페이지 전용 스타일(웹 `pages.css`)은 각 화면 파일 아래 `StyleSheet.create`로 옮긴다

## 1단계에서 원본과 달라진 점

- `api/client.js`: 상대경로 `/api/...` 앞에 `API_URL` 을 붙인다. `URLSearchParams` 대신 직접 쿼리 문자열을 만들고, 값이 `undefined`/`null` 인 항목은 보내지 않는다 (원본은 `"undefined"` 문자열로 보냈음)
- `api/auth.js`: `socialLogin()` 은 5단계 전까지 "준비 중" 에러를 던진다
- `store/AppStateProvider.jsx`: 저장소를 다 읽기 전(`hydrated=false`)에는 아무것도 그리지 않고 스플래시를 유지한다. 읽기 전에는 저장하지 않는다

## 2단계에서 원본과 달라진 점

- 폰트: 웹은 Noto Sans KR(Google Fonts)을 불러오지만 앱은 시스템 폰트를 쓴다. 안드로이드 한글 시스템 폰트는 Noto Sans CJK라 거의 같고, iOS는 Apple SD Gothic Neo(웹 폰트 목록의 두 번째 후보)다. 4개 굵기 폰트 파일을 넣으면 앱 용량이 크게 늘어서 보류
- 누르는 행(ListRow·SettingRow·BusRow·NotificationCard)과 버튼·칩은 누르는 동안 배경이 살짝 바뀐다 (웹에는 없던 터치 피드백)
- 숫자 입력칸 너비는 웹의 `ch` 단위 대신 `자릿수 × 글자 폭` 근사값

## 3단계에서 원본과 달라진 점

- 화면 전용 부품은 `src/app` 에 둘 수 없어서 `components/` 로 옮겼다: `ArrivalSheet`(B6), `BusNow`, `OptionCard`(웹 `.option-card`), `TransitLive`(C2 버스 혼잡도·지하철 도착정보), `prepIcons`, `TextLink`(웹 `.text-link`), `Spinner`(`Spin`·`Skeleton`·`LoadingLine`)
- `components/KakaoMap.jsx`: 웹에서 키가 없을 때 그리던 지도 그림(react-native-svg)만 있다. props는 웹과 같다 → 4단계에서 내부만 WebView로 바꾼다. 그림 지도는 움직이지 않으므로 `onCenterChange`는 `center`가 바뀔 때만 불린다
- `lib/kakao.js`: (4단계에서 실제 구현) 쓸 수 없으면 null → 목적지 검색은 예시 결과, 주소는 저장된 값 유지
- `lib/transitInfo.js`: 웹 RouteSelectPage·RouteDetailPage에 따로 있던 버스 혼잡도·지하철 도착정보 조회를 하나로 모았다. 노선 선택에서는 둘을 동시에 조회한다 (웹은 차례로). 디버그용 `console.table`/`console.log`는 옮기지 않았다
- `location.state` 대신 경로 파라미터: 홈 `?toast=`(기상 알람에서 미룬 뒤), 로그인 `?message=`(회원가입 완료)·`?error=`(5단계 간편 로그인 실패용)
- 현재 위치: `navigator.geolocation` → `expo-location` (출발 위치 B5, 권한 안내 A5). `app.json` 에 iOS 위치 권한 문구를 넣었다
- 알림 권한(A5·E3)은 6단계(`expo-notifications`)로 미뤘다. E3의 위치 행은 시스템 설정을 열고(`Linking.openSettings`), 위치 권한 상태를 보여준다. 맨 아래 안내 문구는 앱에 맞게 바꿨다
- 기상 알람 → 출발 알람 → 경로 탭은 `router.replace`로 넘어간다 (끈 알람 화면으로 뒤로 가기 해 돌아오지 않게. 웹은 push)
- 웹에서 BottomNav를 그리던 탭 밖 화면(D8 버스 지연 안내)은 스택 화면이라 탭 바가 없다
- 간편 로그인 실패는 토스트로 보여준다 (5단계에서 구현)
- 시작 화면에 개발 빌드(`__DEV__`)에서만 보이는 "화면 목록" 링크를 두었다 (앱에는 주소창이 없음). 화면 목록 맨 위에 `/gallery`를 둔다
- `components/Placeholder.jsx` 는 지웠다

## 4단계: 카카오 지도

- `components/KakaoMap.jsx`: 키(`EXPO_PUBLIC_KAKAO_JS_KEY`)가 있으면 `react-native-webview` 안에서 카카오 JS SDK로 그린다. 키가 없거나 SDK를 못 불러오면 지도 그림으로 돌아간다
- JS 키는 카카오 개발자 콘솔에 등록한 도메인에서만 동작한다 → WebView 페이지를 `source={{ html, baseUrl: WEB_URL }}`(기본 `https://buxby.vercel.app`)로 띄운다. 이 도메인이 콘솔 "Web 플랫폼"에 등록돼 있어야 한다
- `lib/kakaoHtml.js`: WebView에 넣는 페이지. 페이지 안 스크립트는 **문자열로 적는다** (Hermes는 함수 소스를 남기지 않아 `fn.toString()`이 안 된다)
- RN ↔ 페이지: 페이지는 `ReactNativeWebView.postMessage(JSON)`(`ready`·`error`·`center`·`result`), RN은 `injectJavaScript('window.__buxby.xxx(...)')`
- 장소 검색·주소 변환(`lib/kakao.js`)은 루트 레이아웃의 보이지 않는 WebView(`components/KakaoBridge.jsx`)에 물어본다. 준비 전·시간 초과면 null → 화면이 예시 결과·이전 주소로 대신한다
- 지도 위 가운데 핀(`centerPin`)은 터치를 막지 않는다(`pointerEvents: 'none'`)

## 5단계: 간편 로그인

백엔드는 세션 쿠키(JSESSIONID) 방식이고, 소셜 로그인은 시스템 브라우저에서 끝나서 세션도 브라우저에 생긴다. 그래서 일회용 코드로 넘긴다:

1. 앱: `WebBrowser.openAuthSessionAsync(`${WEB_URL}/api/auth/app/social/{provider}?redirect_uri=buxby://auth`, 'buxby://auth')`
   - 웹과 같은 주소(Vercel 프록시)에서 시작해야 소셜 콜백 주소(특히 Google)와 브라우저 세션 쿠키가 맞는다
2. 백엔드(`AppLoginController`): 돌아갈 앱 주소를 "시작 대기"로 브라우저 세션에 적고 `/oauth2/authorization/{provider}` 로 보낸다
   - `AppLoginStartFilter`가 바로 이어지는 그 요청(같은 provider, 1분 이내)에서만 앱 주소로 확정한다. 웹에서 시작한 로그인은 남은 앱 주소를 지운다 (앱 로그인을 중간에 그만둔 브라우저에서 웹으로 로그인해도 웹으로 돌아감)
3. 로그인 성공 → `SecurityConfig` 성공 처리기가 `buxby://auth?socialLogin=success&code=...`(2분, 한 번만) 으로 보낸다. 실패는 `?socialLogin=failed`. 웹에서 시작한 로그인은 예전처럼 웹으로 간다
4. 앱: `POST {API_URL}/api/auth/app/exchange {code}` → 앱 쪽 세션 쿠키가 기기 쿠키 저장소에 생기고, 이후 `getMe()` 등은 이메일 로그인과 같다
- 로그인 화면이 결과를 받아 처리하고, 안드로이드에서 딥링크로 앱이 열리면 `app/auth.jsx`가 처리한다. 같은 코드는 한 번만 교환한다(`api/auth.js`)
- 백엔드 허용 앱 주소: `app.mobile-redirect-prefixes`(환경 변수 `MOBILE_REDIRECT_PREFIXES`, 기본 `buxby://`). **Expo Go는 `exp://`로 돌아와서 기본값으로는 간편 로그인이 안 된다** → 개발 빌드(`npx expo run:android`)로 확인하거나, 로컬 백엔드에만 `buxby://,exp://`를 준다 (운영 서버에 `exp://`를 넣으면 다른 Expo 프로젝트로 코드가 샐 수 있다)
- 일회용 코드는 서버 메모리에 둔다 (서버를 여러 대로 늘리면 공용 저장소로 옮겨야 함)
- iOS는 만료 시각이 없는 세션 쿠키를 앱을 완전히 끄면 지울 수 있다 → 다시 로그인해야 할 수 있다 (오래 유지하려면 토큰 방식이 필요)

## 6단계: 알람

백엔드에는 푸시(FCM·푸시 토큰) API가 없다. 기기 알람은 앱이 맡고, 서버와는 `/api/alarm-sync` 로 맞춘다 (`AlarmSyncController`: "device scheduling itself is client-owned").

- `lib/alarmNotifications.js`: 앱 상태(`plan`·`snooze`·`alarmFired`·`settings`)로 기상·안전·출발 알림을 **기기에 미리 예약**한다 (expo-notifications DATE 트리거). 바뀔 때마다 모두 지우고 다시 건다 (같은 내용이면 건너뜀)
  - 안드로이드 채널 `alarm`: 중요도 MAX, 알람 오디오 용도, 잠금화면 공개. 채널은 만든 뒤 이름·설명 말고는 못 바꾼다 → 바꾸려면 새 ID
  - '정확한 시각 알람'(`settings.exactAlarm`)이 켜져 있으면 기상·안전 알람은 `delivery: 'alarmClock'`(배터리 절약으로 안 미뤄짐). `SCHEDULE_EXACT_ALARM` 권한 필요 (`app.json` `android.permissions`, 안드로이드 14+는 기본 거부 → A5·E3에서 시스템 설정을 연다)
- `components/AlarmWatcher.jsx`: 웹과 같은 감시(15초마다, 앱으로 돌아오면 즉시) + 알림 예약 + 알림을 눌렀을 때 화면 이동(앱이 꺼져 있다가 켜진 경우 포함, `useLastNotificationResponse`)
  - 출발 알람을 실시간 버스로 앞당기는 것은 **앱이 켜져 있을 때만**. 앱이 꺼져 있으면 예정 출발 시각에 울린다
  - 감시 타이머가 울릴 때 같은 알림이 안 떠 있으면 바로 띄운다 (`presentIfMissing`, 예약 알림이 먼저 취소돼 소리 없이 화면만 바뀌는 것 방지)
  - 시작 화면이 로그인 상태라 홈으로 넘어가는 중이면 넘어간 뒤에 알람 화면을 연다 (안 그러면 Redirect가 알람 화면을 홈으로 바꿈)
- `components/AlarmSync.jsx`: 웹과 같음. `document.visibilityState` 대신 `AppState`
- 알람 화면(D5·D6)은 울리는 중이면 안드로이드 뒤로 가기를 막는다 (`lib/useBlockBack.js`). 끄거나 미루면 알림 센터의 알람 알림을 지운다
- 알림 권한: A5 '허용하고 시작하기'에서 위치 → 알림 → (안드로이드) 정확한 알람 순서로 묻는다. E3에서 상태를 보여 주고, 거절했으면 시스템 설정을 연다
- 알림 아이콘은 앱 아이콘을 쓴다 (`assets/android-icon-monochrome.png` 는 아직 Expo 템플릿 그림이라 쓰지 않음)

## 웹 최신 반영 (PR #11~#15)에서 원본과 달라진 점

- `lib/routes.js`·`alarmPlan.js`·`chatAlarm.js`, `api/alarm.js`·`chat.js`·`transit.js` 는 웹 `origin/develop` 그대로 복사. `lib/geolocation.js` 만 expo-location으로 바꿨다
- 로그인 유지 (앱 전용): 로그인하면 `signedIn: true` 를 저장하고 다음 실행 때 시작 화면을 건너뛴다. `components/SessionCheck.jsx` 가 켤 때 한 번 `getMe()` 로 확인해 401이면 로그인 화면으로 보낸다 (서버 연결 실패면 그대로 둠). 로그인 후에는 `lib/session.js` `enterApp()` 이 시작·로그인 화면을 스택에서 걷어 낸다
- AI 비서(`/chat`): 대화는 앱을 끄기 전까지 메모리에만 둔다 (웹 sessionStorage). TopBar는 웹 `backTo="/home"` 대신 보통 뒤로 가기 (더보기에서도 들어오므로)
- 버스를 놓쳤어요(`/route/missed`): 웹은 BottomNav가 있지만 앱은 스택 화면이라 탭 바가 없다. 출발 알람에서는 `replace` 로 넘어간다
- 홈 AI 비서 버튼: 웹처럼 높이 0인 자리에 붙이면 안드로이드는 부모 밖을 누를 수 없어서, 스크롤 영역을 감싼 상자에 `position: absolute` 로 붙였다
- 키보드: 안드로이드도 edge-to-edge라 창이 줄지 않는다 → `Screen`·`BottomSheet` 의 `KeyboardAvoidingView` 를 두 플랫폼 모두 `behavior="padding"` (Expo 키보드 가이드)
- `/gallery`·`/screens` 는 개발 빌드에서만 열린다 (릴리스에서는 시작 화면으로)
- D8 버스 지연 안내는 아직 예시 데이터다. 백엔드 `delay-preview`(시뮬레이션만)·`delay-apply`(테스트용 지연 저장)는 "이동 시간이 늘어 알람을 앞당김" 의미라 "버스가 늦어 알람을 미뤘다"는 D8과 반대여서 연결하지 않았다
- 백엔드에 있지만 웹·앱 모두 아직 안 쓰는 API: `delay-preview`·`delay-apply`, `/api/alarm-operations/{id}/check-now`, `/api/missed-bus/history`, `/api/transit/*`(TAGO), `/api/gyeonggi|incheon/bus/positions`(혼잡도는 아래 collect-batch로 받음)
- 버스 혼잡도(노선 선택 → 경로 상세): `collect-batch` 에 노선 ID 목록 대신 `busTargets`(노선 ID·버스 번호·지역 SEOUL/GYEONGGI/INCHEON·도시 코드)를 보낸다 (`lib/transitInfo.js` `loadBusCongestion`). 백엔드가 지역별 API로 나눠 조회하고, 차량마다 현재 정류장·진행 방향·막차·운행 상태·잔여 좌석을 준다 (`TransitLive` 가 있는 것만 표시)
  - 2026-11-24 기준 인천시 버스위치 API는 공공데이터포털 게이트웨이에서 `04 HTTP_ERROR`(인천 쪽 서버 무응답)라 인천 버스 혼잡도는 실패로 나온다. ODsay 인천 노선 ID(`365000041` 형식)를 인천 API가 받는지도 API가 살아나면 확인해야 한다

## 릴리스 APK (로컬 빌드)

```
npx expo prebuild --platform android --clean        # android/ 생성 (package.json scripts가 바뀌면 되돌린다)
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
# → android/app/build/outputs/apk/release/app-release.apk
```

- 안드로이드 패키지 이름: `com.buxby.app` (`app.json`)
- Windows 경로 260자 제한: react-native-gesture-handler 3.x(expo-router가 씀)가 `../shared` 의 C++을 컴파일해서 오브젝트 경로가 330자를 넘는다. SDK 기본 CMake 3.22.1의 ninja 1.10은 이걸 못 다룬다
  - 준비 (PC마다 한 번): 레지스트리 `LongPathsEnabled=1` (관리자 권한) + Android SDK에 `cmake;3.31.6` 설치 (ninja 1.12 포함)
  - `plugins/withWindowsCMake.js` 가 prebuild 때 `android/local.properties` 에 `cmake.dir` 을 적어 모든 모듈이 3.31.6을 쓰게 한다
- 서명: 지금은 prebuild 기본값인 **디버그 키**로 서명된다. 직접 설치해서 테스트하는 데는 문제없지만 Play 스토어에 올리려면 업로드 키와 서명 설정이 필요하다
- `EXPO_PUBLIC_*` 는 빌드할 때 코드에 들어간다 → `.env.local` 을 채운 다음 빌드한다 (카카오 키가 없으면 지도 자리에 그림 지도가 나온다)

## 알려진 문제

- `package.json` 의 `overrides: { "react-dom": "$react" }` 는 지우지 않는다. expo-router가 웹용으로 끌어오는 `react-dom@19.3.1` 이 RN의 `react@19.3.0` 과 peer 충돌을 일으켜 `npm install` 이 실패한다
- 앱 아이콘·스플래시·안드로이드 적응형 아이콘(`assets/icon.png`·`android-icon-*.png`·`splash-icon.png`)은 아직 Expo 템플릿 그림이다. 웹 로고(`assets/logo.jpg`, 512px)로 바꾸려면 1024px PNG가 필요하다
