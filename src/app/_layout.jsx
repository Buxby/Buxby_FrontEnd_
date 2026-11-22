import { useCallback } from 'react'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import AlarmSync from '../components/AlarmSync'
import AlarmWatcher from '../components/AlarmWatcher'
import KakaoBridge from '../components/KakaoBridge'
import SessionCheck from '../components/SessionCheck'
import { AppStateProvider } from '../store/AppStateProvider'
import { colors } from '../theme/tokens'

// 저장된 상태(AsyncStorage)를 다 읽을 때까지 스플래시 화면을 유지한다
SplashScreen.preventAutoHideAsync()

// 간편 로그인 딥링크(buxby://auth?socialLogin=...)는 app/auth.jsx 화면이 받는다 (웹 App.jsx의 SocialLoginRedirect)
// 알람 감시·기기 알림 예약(AlarmWatcher), 서버 알람 동기화(AlarmSync), 저장된 로그인 확인(SessionCheck)은 화면 밖에서 돈다
export default function RootLayout() {
  const hideSplash = useCallback(() => SplashScreen.hide(), [])

  return (
    <SafeAreaProvider>
      <AppStateProvider onHydrated={hideSplash}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgCanvas } }}>
          {/* 알람이 울리는 화면은 뒤로 스와이프로 닫히지 않게 한다 */}
          <Stack.Screen name="alarm/wake" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="alarm/depart" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="auth" options={{ gestureEnabled: false, animation: 'fade' }} />
        </Stack>
        <AlarmWatcher />
        <AlarmSync />
        <SessionCheck />
        {/* 장소 검색·주소 변환용 카카오 SDK 창구 (보이지 않음) */}
        <KakaoBridge />
      </AppStateProvider>
    </SafeAreaProvider>
  )
}
