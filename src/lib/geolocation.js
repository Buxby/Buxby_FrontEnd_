import * as Location from 'expo-location'

// 현재 위치 한 번 조회 ({ lat, lng }). 권한 거부·시간 초과면 오류 메시지와 함께 실패한다
// 웹 lib/geolocation.js 는 navigator.geolocation → 앱은 expo-location
export async function currentPosition({ timeout = 10000 } = {}) {
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== 'granted') {
    throw new Error('위치 권한이 꺼져 있어요. 설정에서 위치 권한을 허용해 주세요.')
  }
  let timer
  const timedOut = new Promise((_, reject) => {
    timer = setTimeout(reject, timeout)
  })
  try {
    const { coords } = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      timedOut,
    ])
    return { lat: coords.latitude, lng: coords.longitude }
  } catch {
    throw new Error('현재 위치를 확인하지 못했어요.')
  } finally {
    clearTimeout(timer)
  }
}
