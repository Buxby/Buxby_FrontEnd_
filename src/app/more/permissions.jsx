import { useCallback, useEffect, useState } from 'react'
import { AppState, Linking, Platform } from 'react-native'
import * as Location from 'expo-location'
import { Content, Screen, TopBar } from '../../components/layout'
import { Card, Divider, Notice, SectionLabel, SettingRow, Toast } from '../../components/display'
import {
  getExactAlarmStatus,
  getNotificationStatus,
  requestExactAlarmPermission,
  requestNotificationPermission,
} from '../../lib/alarmNotifications'
import { useAppState } from '../../store/context'
import { useToast } from '../../lib/useToast'

// 권한 상태 → 표시 문구 (웹은 위치 "앱 사용 중" 고정, 알림은 브라우저 권한)
const LOCATION_LABEL = { granted: '앱 사용 중', denied: '허용 안 함', undetermined: '묻기 전' }
const NOTI_LABEL = { granted: '허용됨', denied: '차단됨', undetermined: '묻기 전' }

// E3 권한·알림 설정 — 웹 pages/more/PermissionSettingsPage.jsx
export default function PermissionSettingsScreen() {
  const { state, setSetting } = useAppState()
  const [toast, showToast] = useToast()
  const [locationStatus, setLocationStatus] = useState(null)
  const [notiStatus, setNotiStatus] = useState(null)
  const [exactStatus, setExactStatus] = useState(null)

  const readStatus = useCallback(() => {
    Location.getForegroundPermissionsAsync()
      .then(({ status }) => setLocationStatus(status))
      .catch(() => setLocationStatus(null))
    getNotificationStatus().then(setNotiStatus)
    getExactAlarmStatus().then(setExactStatus)
  }, [])

  // 시스템 설정에서 권한을 바꾸고 돌아오면 다시 읽는다
  useEffect(() => {
    readStatus()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && readStatus())
    return () => sub.remove()
  }, [readStatus])

  // 웹은 "브라우저 설정에서 바꾸세요" 안내만 했다 → 앱은 시스템 설정의 앱 권한 화면을 연다
  const openSettings = () => Linking.openSettings().catch(() => showToast('설정 앱을 열지 못했어요.'))

  // 켜면 권한을 묻는다. 이미 거절했으면 시스템이 다시 묻지 않으므로 설정 화면으로 보낸다
  const toggleNotifications = async (value) => {
    setSetting('notifications', value)
    if (!value) return
    const status = notiStatus === 'granted' ? 'granted' : await requestNotificationPermission()
    setNotiStatus(status)
    if (status !== 'granted') {
      showToast('설정에서 버스비 알림을 허용해야 알람이 울려요.')
      openSettings()
    }
  }

  // 안드로이드 12+: 시스템의 '알람 및 리마인더' 허용 화면을 연다
  const toggleExact = async (value) => {
    setSetting('exactAlarm', value)
    if (value && Platform.OS === 'android' && exactStatus !== 'granted') {
      setExactStatus(await requestExactAlarmPermission())
    }
  }

  const exactNote = Platform.OS === 'android' && state.settings.exactAlarm && exactStatus && exactStatus !== 'granted'

  return (
    <Screen>
      <TopBar title="권한·알림 설정" />
      <Content gap={12}>
        <SectionLabel>권한</SectionLabel>
        <Card>
          <SettingRow
            title="위치 접근"
            description="출발 감지·경로 계산에만 사용해요"
            value={LOCATION_LABEL[locationStatus] ?? '확인 중'}
            onPress={openSettings}
          />
          <Divider />
          <SettingRow
            title="알림"
            description={`기상·출발·지연 알림을 받아요 (기기: ${NOTI_LABEL[notiStatus] ?? '확인 중'})`}
            checked={state.settings.notifications}
            onToggle={toggleNotifications}
          />
          <Divider />
          <SettingRow
            title="정확한 시각 알람"
            description={
              Platform.OS === 'android'
                ? `배터리 절약 중에도 정해 둔 시각에 울려요 (기기: ${exactStatus === 'granted' ? '허용됨' : '허용 필요'})`
                : '정해 둔 시각에 울려요'
            }
            checked={state.settings.exactAlarm}
            onToggle={toggleExact}
          />
        </Card>
        {exactNote && (
          <Notice>&apos;알람 및 리마인더&apos;를 허용하지 않으면 기기가 배터리를 아끼느라 알람이 몇 분 늦게 울릴 수 있어요.</Notice>
        )}
        <SectionLabel>개인정보</SectionLabel>
        <Card>
          <SettingRow
            title="위치정보 이용 동의 내역"
            value="보기"
            onPress={() => showToast('동의 내역 화면은 준비 중이에요.')}
          />
          <Divider />
          <SettingRow
            title="위치 기록 삭제"
            description="기기와 서버의 출발 기록을 지워요"
            value="삭제"
            onPress={() => showToast('출발 기록 삭제는 백엔드 연동 후 동작해요.')}
          />
        </Card>
        <Notice>
          앱을 닫아 두어도 기상·출발 알람이 울려요. 실시간 버스에 맞춰 출발 알람을 앞당기는 기능은 앱이 켜져 있을 때만 동작해요.
        </Notice>
      </Content>
      <Toast message={toast} />
    </Screen>
  )
}
