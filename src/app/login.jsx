import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams, useNavigation } from 'expo-router'
import AppText from '../components/AppText'
import { Content, Footer, Screen, TopBar } from '../components/layout'
import { Button, InputField, SocialLoginButton } from '../components/controls'
import { Notice, Toast } from '../components/display'
import TextLink from '../components/TextLink'
import { getMe, login, socialLogin } from '../api/auth'
import { SKIP_LOGIN } from '../config'
import { enterApp } from '../lib/session'
import { useToast } from '../lib/useToast'
import { useAppState } from '../store/context'
import { colors } from '../theme/tokens'

// A2 로그인 · A3 로그인 오류 — 웹 pages/auth/LoginPage.jsx
// 웹 location.state.message · error → ?message= · ?error= 파라미터
export default function LoginScreen() {
  const params = useLocalSearchParams()
  const navigation = useNavigation()
  const { state, update } = useAppState()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(typeof params.error === 'string' ? params.error : '')
  const [submitting, setSubmitting] = useState(false)
  const [socialBusy, setSocialBusy] = useState(false)
  const [toast, showToast] = useToast(2800)
  const notice = typeof params.message === 'string' ? params.message : ''

  const canSubmit = SKIP_LOGIN || (email.trim() && password && !submitting)
  const next = state.permissionsDone ? '/home' : '/permissions'
  // 다음 실행 때 시작 화면을 건너뛰도록 기억하고, 로그인 화면들을 스택에서 걷어 낸다
  const enter = () => {
    update({ signedIn: true })
    enterApp(next)
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    if (SKIP_LOGIN) {
      enter()
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await login({ email: email.trim(), password })
      const me = await getMe()
      if (!me) throw new Error('로그인 상태를 확인할 수 없습니다.')
      enter()
    } catch (err) {
      // 백엔드 메시지를 그대로 보여준다 (예: "이메일 또는 비밀번호가 올바르지 않습니다.")
      setError(err.message || '로그인에 실패했어요.')
      setPassword('')
    } finally {
      setSubmitting(false)
    }
  }

  // 시스템 브라우저로 로그인하고 앱 주소(buxby://auth)로 돌아온다 (api/auth.js)
  const social = async (provider) => {
    if (socialBusy) return
    setSocialBusy(true)
    setError('')
    try {
      const me = await socialLogin(provider)
      // 안드로이드에서 /auth 딥링크 화면이 먼저 떠서 처리 중이면 그쪽이 이동시킨다
      if (me && navigation.isFocused()) enter()
    } catch (err) {
      showToast(err.message || '간편 로그인에 실패했어요.')
    } finally {
      setSocialBusy(false)
    }
  }

  return (
    <Screen bg="surface">
      <TopBar title="" backTo="/" />
      <Content gap={16}>
        <View style={styles.heading}>
          <AppText variant="titleS" color="brand">
            버스비
          </AppText>
          <AppText variant="titleL" accessibilityRole="header">
            다시 만나서 반가워요
          </AppText>
        </View>
        {notice ? <Notice>{notice}</Notice> : null}
        <InputField
          label="이메일"
          type="email"
          autoComplete="email"
          textContentType="emailAddress"
          placeholder="이메일을 입력하세요"
          value={email}
          onChangeText={setEmail}
          returnKeyType="next"
        />
        <InputField
          label="비밀번호"
          type="password"
          autoComplete="current-password"
          textContentType="password"
          placeholder="비밀번호를 입력하세요"
          value={password}
          error={error}
          onChangeText={setPassword}
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
        />
        <Button disabled={!canSubmit} onPress={handleSubmit}>
          {submitting ? '로그인 중…' : '로그인'}
        </Button>
        <View style={styles.or}>
          <View style={styles.orLine} />
          <AppText variant="caption" color="tertiary">
            또는 간편 로그인
          </AppText>
          <View style={styles.orLine} />
        </View>
        <SocialLoginButton provider="kakao" onPress={() => social('kakao')} />
        <SocialLoginButton provider="naver" onPress={() => social('naver')} />
        <SocialLoginButton provider="google" onPress={() => social('google')} />
      </Content>
      <Footer>
        <TextLink prompt="아직 계정이 없나요?" label="회원가입" onPress={() => router.push('/signup')} />
      </Footer>
      <Toast message={toast} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  heading: { gap: 8, paddingBottom: 8 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.borderDefault },
})
