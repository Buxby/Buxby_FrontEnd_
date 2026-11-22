import { useCallback } from 'react'
import { BackHandler } from 'react-native'
import { useFocusEffect } from 'expo-router'

// 안드로이드 뒤로 가기 버튼을 막는다 (앱 전용). 울리는 알람 화면을 끄지 않고 빠져나가지 못하게
// iOS 스와이프는 _layout.jsx 의 gestureEnabled: false 로 막는다
export function useBlockBack(blocked) {
  useFocusEffect(
    useCallback(() => {
      if (!blocked) return undefined
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
      return () => sub.remove()
    }, [blocked]),
  )
}
