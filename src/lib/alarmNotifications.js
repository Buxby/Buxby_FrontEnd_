// 기기 알림 (6단계) — 웹은 페이지가 열려 있을 때만 Notification을 띄웠다.
// 앱은 앱이 꺼져 있어도 울리도록 기상·안전·출발 알람을 기기에 미리 예약한다 (expo-notifications).
// - 알림을 누르면 data.path 화면(/alarm/wake, /alarm/depart)으로 간다 (components/AlarmWatcher.jsx)
// - 출발 알람: 앱이 켜져 있으면 실시간 버스 접근을 보고 더 일찍 울릴 수 있다 (AlarmWatcher).
//   앱이 꺼져 있으면 버스 조회를 못 하므로 예정 출발 시각에 울린다
import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { activeSnooze, snoozeLimitAt } from './snooze'

export const ALARM_CHANNEL = 'alarm'

// 앱이 켜져 있을 때 온 알림도 소리와 함께 보여준다 (안드로이드는 소리를 끄면 위쪽 알림이 뜨지 않는다)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

// 안드로이드 13+는 채널이 하나라도 있어야 권한 요청 창이 뜬다 → 권한 요청 전에 만든다.
// 채널은 한 번 만들면 이름·설명 말고는 바꿀 수 없다 (바꾸려면 새 채널 ID를 써야 함)
// 안드로이드 enum들은 런타임에 export * 로 나오지만 eslint-plugin-import가 컴파일된 enum 파일을 읽지 못해 오탐한다
/* eslint-disable import/namespace */
const { AndroidImportance, AndroidNotificationVisibility, AndroidAudioUsage } = Notifications
/* eslint-enable import/namespace */

let channelReady = null
export function ensureAlarmChannel() {
  if (Platform.OS !== 'android') return Promise.resolve()
  channelReady ??= Notifications.setNotificationChannelAsync(ALARM_CHANNEL, {
    name: '기상·출발 알람',
    description: '버스 시간에 맞춘 기상 알람과 출발 알림',
    importance: AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 800, 400, 800, 400, 800],
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
    audioAttributes: { usage: AndroidAudioUsage.ALARM },
  }).catch(() => {
    channelReady = null
  })
  return channelReady
}

// 'granted' | 'denied' | 'undetermined'
export async function getNotificationStatus() {
  try {
    const { status } = await Notifications.getPermissionsAsync()
    return status
  } catch {
    return 'undetermined'
  }
}

export async function requestNotificationPermission() {
  await ensureAlarmChannel()
  try {
    const { status } = await Notifications.requestPermissionsAsync()
    return status
  } catch {
    return 'denied'
  }
}

// 정확한 알람 (안드로이드 12+). 허용하지 않으면 기기가 배터리 절약을 위해 몇 분 늦게 울릴 수 있다
export async function getExactAlarmStatus() {
  if (Platform.OS !== 'android') return 'granted'
  try {
    const { status } = await Notifications.getExactAlarmPermissionsAsync()
    return status
  } catch {
    return 'undetermined'
  }
}

// 시스템 설정 화면을 연다 (돌아오면 결과를 돌려준다)
export async function requestExactAlarmPermission() {
  if (Platform.OS !== 'android') return 'granted'
  try {
    const { status } = await Notifications.requestExactAlarmPermissionsAsync()
    return status
  } catch {
    return 'denied'
  }
}

// 알람 종류별 알림 문구 (웹 AlarmWatcher의 notify 문구)
export function alarmText(kind, plan, body) {
  if (kind === 'wake') return { title: '일어날 시간이에요!', body: `${plan.bus} 타러 갈 준비를 시작하세요.` }
  if (kind === 'safety') {
    return { title: '아직 알람을 끄지 않았어요', body: '미루기 상한 시각이에요. 지금 일어나야 버스를 탈 수 있어요.' }
  }
  return { title: '지금 나가야 해요', body: body ?? `${plan.bus} 탈 시간이에요.` }
}

// 지금 상태로 기기에 걸어 둘 알람 목록 (지난 시각·이미 울린 알람은 뺀다)
export function alarmSchedule(state, now = Date.now()) {
  const plan = state.alarmSet ? state.plan : null
  if (!plan || !state.settings.notifications) return []
  const id = plan.reservationId
  const fired = state.alarmFired ?? {}
  const { settings } = state
  const list = []
  // '정확한 시각 알람'을 켜면 기상·안전 알람은 setAlarmClock (배터리 절약으로 미뤄지지 않음, 상태 표시줄에 알람 아이콘)
  const alarmDelivery = settings.exactAlarm ? 'alarmClock' : 'bestEffort'

  const wakeAt = new Date(activeSnooze(state)?.until ?? plan.wakeTime)
  if (fired.wake !== id && wakeAt.getTime() > now) {
    list.push({
      kind: 'wake',
      at: wakeAt,
      ...alarmText('wake', plan),
      path: '/alarm/wake',
      delivery: alarmDelivery,
    })
  }

  if (settings.safetyAlarm && fired.dismissed !== id && fired.safety !== id) {
    const limit = snoozeLimitAt(plan, settings)
    if (wakeAt < limit && limit.getTime() > now) {
      list.push({
        kind: 'safety',
        at: limit,
        ...alarmText('safety', plan),
        path: '/alarm/wake',
        delivery: alarmDelivery,
      })
    }
  }

  const leave = new Date(plan.leaveHomeTime)
  if (settings.departNotify && fired.depart !== id && leave.getTime() > now) {
    list.push({
      kind: 'depart',
      at: leave,
      ...alarmText('depart', plan),
      path: '/alarm/depart',
      delivery: 'bestEffort',
    })
  }
  return list.map((a) => ({ ...a, reservationId: id }))
}

function content({ title, body, path, kind, reservationId }) {
  return {
    title,
    body,
    sound: 'default',
    priority: Notifications.AndroidNotificationPriority.MAX,
    data: { path, kind, reservationId },
  }
}

// 이전에 걸어 둔 알람을 모두 지우고 지금 상태대로 다시 건다. 동시에 불려도 차례로 처리한다
let queue = Promise.resolve()
let lastKey = null
export function syncAlarmNotifications(state) {
  const list = alarmSchedule(state)
  const key = JSON.stringify(list.map((a) => [a.kind, a.at.getTime(), a.reservationId, a.body, a.delivery]))
  queue = queue
    .then(async () => {
      if (key === lastKey) return
      await ensureAlarmChannel()
      await Notifications.cancelAllScheduledNotificationsAsync()
      if (list.length > 0 && (await getNotificationStatus()) !== 'granted') {
        lastKey = null
        return
      }
      for (const alarm of list) {
        await Notifications.scheduleNotificationAsync({
          content: content(alarm),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: alarm.at,
            channelId: ALARM_CHANNEL,
            delivery: alarm.delivery,
          },
        })
      }
      lastKey = key
    })
    .catch(() => {
      // 알림을 걸지 못해도 앱이 켜져 있으면 AlarmWatcher가 화면을 띄운다. 다음 변경 때 다시 시도한다
      lastKey = null
    })
  return queue
}

// 앱이 켜져 있을 때 AlarmWatcher가 알람을 울리면, 같은 알림이 이미 떠 있는지 보고 없으면 지금 띄운다.
// (감시 타이머가 예약 알림보다 먼저 돌면 예약 알림이 취소돼 소리 없이 화면만 바뀌는 것을 막는다)
export async function presentIfMissing(alarm) {
  try {
    const shown = await Notifications.getPresentedNotificationsAsync()
    const same = shown.some(({ request }) => {
      const data = request.content.data ?? {}
      return data.kind === alarm.kind && data.reservationId === alarm.reservationId
    })
    if (same) return
    await ensureAlarmChannel()
    await Notifications.scheduleNotificationAsync({ content: content(alarm), trigger: { channelId: ALARM_CHANNEL } })
  } catch {
    // 화면 전환은 AlarmWatcher가 따로 한다
  }
}

// 알람 화면에서 끄거나 미루면 알림 센터에 남은 알람 알림을 지운다 (미룬 뒤 다시 울릴 때 새 알림이 뜨도록)
export function clearPresentedAlarms() {
  return Notifications.dismissAllNotificationsAsync().catch(() => {})
}
