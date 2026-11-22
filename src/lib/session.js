import { router } from 'expo-router'

// 로그인을 마치고 앱으로 들어간다 (앱 전용).
// 시작·로그인 화면을 스택에서 모두 걷어 내서, 홈에서 뒤로 가기를 눌러도 로그인 화면으로 돌아가지 않게 한다
export function enterApp(next) {
  if (router.canDismiss()) router.dismissAll()
  router.replace(next)
}
