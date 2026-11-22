import { useEffect, useRef } from 'react'
import { router, usePathname, useRootNavigationState } from 'expo-router'
import { getMe } from '../api/auth'
import { SKIP_LOGIN } from '../config'
import { useAppState } from '../store/context'

// 앱을 켤 때 한 번, 저장된 로그인(세션 쿠키)이 아직 살아 있는지 확인한다 (앱 전용).
// 시작 화면은 signedIn이면 바로 홈으로 넘어가므로, 세션이 만료됐으면 여기서 로그인 화면으로 보낸다.
// 서버에 연결하지 못하면 그대로 둔다 (오프라인에서도 저장된 일정·알람은 볼 수 있게)
export default function SessionCheck() {
  const { state, update } = useAppState()
  const navReady = Boolean(useRootNavigationState()?.key)
  const pathname = usePathname()
  const latestPath = useRef(pathname)
  const checked = useRef(false)

  useEffect(() => {
    latestPath.current = pathname
  })

  useEffect(() => {
    if (SKIP_LOGIN || checked.current || !navReady || !state.signedIn) return
    checked.current = true
    getMe()
      .then((me) => {
        if (me) return
        update({ signedIn: false })
        // 알람이 울리는 화면은 덮지 않는다 (알람을 끈 뒤 다른 화면에서 로그인하면 된다)
        if (latestPath.current.startsWith('/alarm/wake') || latestPath.current.startsWith('/alarm/depart')) return
        router.replace({ pathname: '/login', params: { error: '로그인이 만료됐어요. 다시 로그인해 주세요.' } })
      })
      .catch(() => {})
  }, [navReady, state.signedIn, update])

  return null
}
