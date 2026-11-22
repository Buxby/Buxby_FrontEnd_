import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { router, usePathname, useRootNavigationState } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { getBusApproach } from '../api/transit'
import { catchableArrival, remainingSeconds, shouldDepart, stopsLabel } from '../lib/busApproach'
import { activeSnooze, snoozeLimitAt } from '../lib/snooze'
import { alarmText, presentIfMissing, syncAlarmNotifications } from '../lib/alarmNotifications'
import { useAppState } from '../store/context'

const TICK_MS = 15000
const POLL_MS = 30000
const LOOKAHEAD_MIN = 15 // 출발 예정 15분 전부터 버스 접근을 조회
const GRACE_MIN = 30 // 예정 시각이 30분 넘게 지나면 울리지 않는다
const ALARM_PATHS = ['/alarm/wake', '/alarm/depart']

const minutes = (n) => n * 60000

// 웹 components/AlarmWatcher.jsx 의 앱 버전
// - 앱이 켜져 있는 동안 기상 시각과 실시간 버스 접근을 보고 알람 화면을 띄운다 (웹과 같음)
//   출발 알람: 탈 수 있는 버스가 '도보 + 여유' 시간 안으로 들어오면 울리고,
//   실시간 정보가 없으면(조회 실패·도착 정보 없음) 예정 출발 시각에 울린다
// - 앱이 꺼져 있어도 울리도록 기기 알림을 예약한다 (lib/alarmNotifications.js)
// - 알림을 누르면 알람 화면으로 간다. 백그라운드에서 돌아오면 바로 한 번 확인한다 (JS 타이머는 백그라운드에서 멈춤)
export default function AlarmWatcher() {
  const { state, update } = useAppState()
  const pathname = usePathname()
  const navReady = Boolean(useRootNavigationState()?.key)
  const latest = useRef({ state, pathname, navReady })
  const polling = useRef({ reservationId: null, at: 0, busy: false })
  const pending = useRef(null)

  useEffect(() => {
    latest.current = { state, pathname, navReady }
  })

  // 화면 이동은 내비게이션이 준비된 뒤에 한다.
  // 시작 화면(/)이 로그인 상태라 홈으로 넘어가는 중이면 넘어간 다음에 연다 (안 그러면 알람 화면이 홈으로 바뀐다)
  const flush = useCallback(() => {
    const path = pending.current
    const { state: current, pathname: here, navReady: ready } = latest.current
    if (!path || !ready) return
    if (here === '/' && current.signedIn) return
    pending.current = null
    if (here !== path) router.push(path)
  }, [])

  const openScreen = useCallback(
    (path) => {
      pending.current = path
      flush()
    },
    [flush],
  )

  useEffect(() => {
    flush()
  }, [navReady, pathname, flush])

  // 기기 알림 예약을 지금 상태에 맞춘다 (같은 내용이면 다시 걸지 않는다)
  const { alarmSet, plan, snooze, alarmFired, settings } = state
  useEffect(() => {
    syncAlarmNotifications(latest.current.state)
  }, [alarmSet, plan, snooze, alarmFired, settings])

  // 설정 앱에서 알림 권한을 허용하고 돌아온 경우 등 — 앱으로 돌아오면 다시 맞춘다
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncAlarmNotifications(latest.current.state))
    return () => sub.remove()
  }, [])

  // 알림을 눌러 들어온 경우 (앱이 꺼져 있다가 켜진 경우 포함)
  const response = Notifications.useLastNotificationResponse()
  const handled = useRef(null)
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return
    const { identifier, content } = response.notification.request
    if (handled.current === identifier) return
    handled.current = identifier
    Notifications.clearLastNotificationResponseAsync().catch(() => {})
    const { path, reservationId } = content.data ?? {}
    const current = latest.current.state
    // 지난 예약(취소·변경)의 알림이면 무시한다
    if (!ALARM_PATHS.includes(path) || !current.alarmSet || current.plan?.reservationId !== reservationId) return
    openScreen(path)
  }, [response, openScreen])

  const reservationId = alarmSet && plan ? plan.reservationId : null

  useEffect(() => {
    if (!reservationId) return undefined

    // body: 출발 알람을 실시간 버스로 앞당겼을 때의 안내 문구
    const fire = (kind, path, body) => {
      const { state: current } = latest.current
      update({ alarmFired: { ...current.alarmFired, [kind]: reservationId } })
      if (current.settings.notifications) {
        presentIfMissing({ ...alarmText(kind, current.plan, body), path, kind, reservationId })
      }
      openScreen(path)
    }

    // 기상 알람: 미뤘으면 미룬 시각에 다시 울리고, 끄지 않은 채 미루기 상한이 되면 안전 알람을 한 번 더 울린다
    const checkWake = (now, current) => {
      const fired = current.alarmFired ?? {}
      const target = new Date(activeSnooze(current)?.until ?? current.plan.wakeTime).getTime()
      if (fired.wake !== reservationId) {
        if (now >= target && now < target + minutes(GRACE_MIN)) fire('wake', '/alarm/wake')
        return
      }
      if (!current.settings.safetyAlarm || fired.dismissed === reservationId || fired.safety === reservationId) return
      const limit = snoozeLimitAt(current.plan, current.settings).getTime()
      if (target < limit && now >= limit && now < limit + minutes(GRACE_MIN)) fire('safety', '/alarm/wake')
    }

    const checkDepart = async (now, current) => {
      if (!current.settings.departNotify || current.alarmFired?.depart === reservationId) return
      const leave = new Date(current.plan.leaveHomeTime).getTime()
      if (now < leave - minutes(LOOKAHEAD_MIN) || now >= leave + minutes(GRACE_MIN)) return

      const detail = current.routeDetail
      const walk = detail?.walkToStop ?? 0
      const buffer = current.settings.bufferMinutes
      const poll = polling.current
      if (poll.reservationId !== reservationId) Object.assign(poll, { reservationId, at: 0 })

      let approach = current.lastApproach?.reservationId === reservationId ? current.lastApproach : null
      if (detail?.approach && !poll.busy && now - poll.at >= POLL_MS) {
        poll.busy = true
        poll.at = now
        try {
          const json = await getBusApproach(detail.approach)
          approach = { ...json, reservationId, receivedAt: new Date().toISOString() }
          update({ lastApproach: approach })
        } catch {
          approach = null
        } finally {
          poll.busy = false
        }
      }

      if (approach?.status === 'FOUND') {
        const arrivals = approach.arrivals.map((a) => ({ ...a, arrivalSeconds: remainingSeconds(a, approach.receivedAt, now) }))
        if (shouldDepart(arrivals, walk, buffer)) {
          const bus = catchableArrival(arrivals, walk)
          fire(
            'depart',
            '/alarm/depart',
            `${bus.routeNo}번이 ${stopsLabel(bus.remainingStops)}, 약 ${Math.ceil(bus.arrivalSeconds / 60)}분 후 도착해요.`,
          )
        }
        return
      }
      if (now >= leave) fire('depart', '/alarm/depart')
    }

    const tick = () => {
      const { state: current } = latest.current
      if (!current.alarmSet || current.plan?.reservationId !== reservationId) return
      const now = Date.now()
      checkWake(now, current)
      checkDepart(now, current)
    }

    tick()
    const timer = setInterval(tick, TICK_MS)
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick())
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [reservationId, update, openScreen])

  return null
}
