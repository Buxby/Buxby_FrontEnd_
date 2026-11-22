import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Bot, MapPin, Send } from 'lucide-react-native'
import AppText from '../components/AppText'
import { Screen, TopBar, useGutter } from '../components/layout'
import { Button, Chip, inputFont } from '../components/controls'
import { Badge, Notice, Toast } from '../components/display'
import { sendChat } from '../api/chat'
import { deleteReservation } from '../api/alarm'
import { confirmScheduled } from '../lib/alarmPlan'
import { chatAlarmState, isMissedTransit, parsePlaceCandidates } from '../lib/chatAlarm'
import { currentPosition } from '../lib/geolocation'
import { clockLabel } from '../lib/time'
import { useToast } from '../lib/useToast'
import { useAppState } from '../store/context'
import { colors, radius } from '../theme/tokens'

const WEEKDAYS = '일월화수목금토'
const GREETING = {
  id: 'greeting',
  role: 'bot',
  text: '안녕하세요! 도착하고 싶은 곳과 시간을 말해 주면 기상·출발 시각을 계산해 알람까지 맞춰 드려요.\n버스를 놓쳤을 때도 말해 주세요.',
}
const SUGGESTIONS = ['내일 오전 9시까지 동양미래대학교 가고 싶어', '버스 놓쳤어']
const NEW_CHAT = { sessionId: null, messages: [GREETING] }

// 대화는 앱을 끄기 전까지만 남긴다 (웹은 sessionStorage = 탭을 닫기 전까지. 서버 대화 세션도 일정 시간이 지나면 사라진다)
let savedChat = NEW_CHAT

function dateTimeLabel(value) {
  if (!value) return '-'
  const d = new Date(value)
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]}) ${clockLabel(d)}`
}

// 서버 오류(5xx)는 응답에 이유가 없어서 상태 코드로 안내한다
function friendlyError(err) {
  if (err.status === 401) return '로그인해야 AI 비서를 쓸 수 있어요.'
  if (err.status === 503) return 'AI가 지금 혼잡해서 답하지 못했어요. 잠시 후 다시 보내 주세요.'
  if (err.status === 502) return 'AI나 교통 정보 서버에서 답을 받지 못했어요. 잠시 후 다시 보내 주세요.'
  if (err.status === 504 || err.status === 0) return '응답이 너무 늦어 연결이 끊겼어요. 잠시 후 다시 보내 주세요.'
  return err.message
}

function PlanCard({ journey }) {
  const range =
    journey.minRouteMinutes && journey.maxRouteMinutes && journey.minRouteMinutes !== journey.maxRouteMinutes
      ? `${journey.minRouteMinutes}~${journey.maxRouteMinutes}분`
      : `${journey.routeMinutes}분`
  return (
    <View style={styles.plan}>
      {[
        ['기상', dateTimeLabel(journey.wakeTime)],
        ['출발', dateTimeLabel(journey.leaveHomeTime)],
        ['도착', dateTimeLabel(journey.desiredArrivalTime)],
        ['이동', range],
        ['준비', `${journey.preparationMinutes}분`],
      ].map(([k, v]) => (
        <View key={k} style={styles.planRow}>
          <AppText variant="caption" color="secondary">
            {k}
          </AppText>
          <AppText variant="bodySMedium" style={styles.planValue}>
            {v}
          </AppText>
        </View>
      ))}
    </View>
  )
}

function BotAvatar() {
  return (
    <View style={styles.avatar}>
      <Bot size={20} color={colors.iconBrand} />
    </View>
  )
}

// F1 AI 비서 (/api/ai/chat): 자연어로 경로·알람 계산 → 확인 후 저장 → 홈 알람으로 사용, 버스 놓침 대체 경로
// — 웹 pages/chat/ChatPage.jsx
export default function ChatScreen() {
  const { state, update } = useAppState()
  const gutter = useGutter()
  const [chat, setChat] = useState(savedChat)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [toast, showToast] = useToast()
  const scrollRef = useRef(null)
  const { messages, sessionId } = chat
  const last = messages[messages.length - 1]

  useEffect(() => {
    savedChat = chat
  }, [chat])

  const push = (message) =>
    setChat((c) => ({ ...c, messages: [...c.messages, { id: `${Date.now()}-${c.messages.length}`, ...message }] }))

  // extra: 서버로 함께 보낼 값 (선택한 목적지 주소, 저장 확인, 현재 위치 등)
  const send = async (text, extra = {}, shown = text) => {
    const message = text.trim()
    if (!message || sending) return
    setSending(true)
    setInput('')
    push({ role: 'user', text: shown })

    const body = { message, sessionId, bufferMinutes: state.settings.bufferMinutes, ...extra }
    // 출발지는 홈에서 정한 위치. '놓쳤어'나 위치 요청에 답할 때는 현재 위치로 쓰이므로 보내지 않는다
    const waitingLocation = last?.status === 'LOCATION_REQUIRED'
    if (state.origin && !extra.startLatitude && !waitingLocation && !isMissedTransit(message)) {
      body.startLatitude = state.origin.lat
      body.startLongitude = state.origin.lng
    }

    try {
      const res = await sendChat(body)
      setChat((c) => ({
        sessionId: res.sessionId ?? c.sessionId,
        messages: [
          ...c.messages,
          {
            id: `${Date.now()}-bot`,
            role: 'bot',
            text: res.reply,
            status: res.status,
            journey: res.journey,
            reservationId: res.reservationId,
            missingFields: res.missingFields ?? [],
          },
        ],
      }))
    } catch (err) {
      push({ role: 'bot', text: friendlyError(err), status: err.status === 401 ? 'LOGIN' : 'ERROR' })
    } finally {
      setSending(false)
    }
  }

  const sendLocation = async (useOrigin) => {
    try {
      const pos = useOrigin ? state.origin : await currentPosition()
      await send(
        '현재 위치야',
        { startLatitude: pos.lat, startLongitude: pos.lng },
        useOrigin ? `${state.origin.name}에서 출발할게` : '📍 현재 위치 보내기',
      )
    } catch (err) {
      showToast(err.message)
    }
  }

  // 저장된 예약을 홈 알람으로 쓴다. 지금 맞춰 둔 알람이 있으면 그 예약은 지운다
  const applyAsHomeAlarm = async (msg) => {
    const next = chatAlarmState(msg.journey, msg.reservationId, state.origin)
    if (!next) {
      showToast('이 일정은 홈 알람으로 바꿀 수 없어요. 홈에서 직접 맞춰 주세요.')
      return
    }
    const previous = state.alarmSet && state.plan ? state.plan.reservationId : null
    update({ ...next, origin: state.origin, alarmFired: {} })
    await confirmScheduled(msg.reservationId, msg.journey.wakeTime)
    if (previous && previous !== msg.reservationId) deleteReservation(previous).catch(() => {})
    // 웹 location.state.toast → 홈의 ?toast= 파라미터
    router.navigate({ pathname: '/home', params: { toast: 'AI 비서가 계산한 일정으로 알람을 맞췄어요.' } })
  }

  const newChat = () => setChat(NEW_CHAT)

  return (
    <Screen>
      <TopBar title="AI 비서" action={messages.length > 1 ? { label: '새 대화', onPress: newChat } : undefined} />
      <ScrollView
        ref={scrollRef}
        style={styles.fill}
        contentContainerStyle={[styles.list, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {!state.origin && <Notice>홈에서 출발 위치를 먼저 정해 두면 경로를 바로 계산할 수 있어요.</Notice>}
        {messages.map((msg) => {
          const candidates = msg.status === 'SELECT_DESTINATION' ? parsePlaceCandidates(msg.text) : []
          const isLast = msg === last
          const user = msg.role === 'user'
          return (
            <View key={msg.id} style={[styles.row, user && styles.rowUser]}>
              {!user && <BotAvatar />}
              <View style={[styles.bubble, user ? styles.bubbleUser : styles.bubbleBot]}>
                {candidates.length > 0 ? (
                  <>
                    <AppText variant="bodyS">목적지가 여러 곳 검색됐어요. 하나를 골라 주세요.</AppText>
                    <View style={styles.choices}>
                      {candidates.map((p) => (
                        <Pressable
                          key={p.address}
                          disabled={!isLast || sending}
                          accessibilityRole="button"
                          // 장소 이름을 다시 보내면 새 목적지로 검색되므로, 이름 없이 주소만 골라 보낸다
                          onPress={() =>
                            send('이 주소로 경로 계산해줘', { selectedDestinationAddress: p.address }, `${p.name} (${p.address})`)
                          }
                          style={({ pressed }) => [
                            styles.choice,
                            pressed && styles.choicePressed,
                            (!isLast || sending) && styles.choiceDisabled,
                          ]}
                        >
                          <AppText variant="bodySMedium">{p.name}</AppText>
                          <AppText variant="caption" color="secondary">
                            {p.address}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : (
                  <AppText variant="bodyS" color={user ? 'onBrand' : 'primary'}>
                    {msg.text}
                  </AppText>
                )}

                {msg.journey && ['PLANNED', 'RESERVED', 'ALREADY_SAVED'].includes(msg.status) && (
                  <PlanCard journey={msg.journey} />
                )}

                {msg.status === 'PLANNED' && isLast && (
                  <Button size="m" disabled={sending} onPress={() => send('이 일정으로 알람 저장해줘', { confirmReservation: true })}>
                    이 일정으로 알람 저장
                  </Button>
                )}
                {['RESERVED', 'ALREADY_SAVED'].includes(msg.status) && msg.reservationId && (
                  <>
                    <Badge tone="success" style={styles.selfStart}>
                      {`예약 ${msg.reservationId}번 저장됨`}
                    </Badge>
                    <Button size="m" variant="secondary" disabled={!state.origin} onPress={() => applyAsHomeAlarm(msg)}>
                      홈 알람으로 사용하기
                    </Button>
                    {state.alarmSet && state.plan && (
                      <AppText variant="caption" color="secondary">
                        지금 맞춰 둔 알람은 이 일정으로 바뀌어요.
                      </AppText>
                    )}
                  </>
                )}
                {msg.status === 'LOCATION_REQUIRED' && isLast && (
                  <View style={styles.choices}>
                    <Button size="m" disabled={sending} onPress={() => sendLocation(false)}>
                      <MapPin size={16} color={colors.textOnBrand} />
                      현재 위치 보내기
                    </Button>
                    {state.origin && (
                      <Button size="m" variant="tertiary" disabled={sending} onPress={() => sendLocation(true)}>
                        {`${state.origin.name}에서 출발`}
                      </Button>
                    )}
                  </View>
                )}
                {msg.status === 'LOGIN' && (
                  <Button size="m" variant="secondary" onPress={() => router.push('/login')}>
                    로그인
                  </Button>
                )}
              </View>
            </View>
          )
        })}
        {sending && (
          <View style={styles.row}>
            <BotAvatar />
            <View style={[styles.bubble, styles.bubbleBot]}>
              <AppText variant="bodyS" color="secondary">
                생각하는 중…
              </AppText>
            </View>
          </View>
        )}
        {messages.length === 1 && (
          <View style={styles.suggestions} accessibilityLabel="예시 질문">
            {SUGGESTIONS.map((s) => (
              <Chip key={s} onPress={() => send(s)} style={styles.suggestion}>
                {s}
              </Chip>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={styles.inputBar}>
        <TextInput
          style={[styles.field, inputFont('bodyM')]}
          value={input}
          onChangeText={setInput}
          placeholder="예: 내일 9시까지 학교 가는 알람 맞춰줘"
          placeholderTextColor={colors.textTertiary}
          maxLength={1000}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => send(input)}
          accessibilityLabel="AI 비서에게 보낼 메시지"
        />
        <Pressable
          onPress={() => send(input)}
          disabled={!input.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel="보내기"
          style={[styles.send, (!input.trim() || sending) && styles.sendDisabled]}
        >
          <Send size={20} color={!input.trim() || sending ? colors.textDisabled : colors.textOnBrand} />
        </Pressable>
      </View>
      <Toast message={toast} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { gap: 12, paddingTop: 8, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, width: '100%' },
  rowUser: { justifyContent: 'flex-end' },
  avatar: { marginTop: 10 },
  bubble: { gap: 10, maxWidth: '85%', paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg },
  bubbleBot: {
    flexShrink: 1,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderTopLeftRadius: radius.sm,
  },
  bubbleUser: { backgroundColor: colors.bgBrand, borderTopRightRadius: radius.sm },
  selfStart: { alignSelf: 'flex-start' },
  choices: { gap: 8 },
  choice: {
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: radius.md,
    backgroundColor: colors.bgCanvas,
  },
  choicePressed: { backgroundColor: colors.bgSubtle },
  choiceDisabled: { opacity: 0.6 },
  plan: { gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: colors.bgBrandSubtle },
  planRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  planValue: { flexShrink: 1, textAlign: 'right' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: { maxWidth: '100%' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
  },
  field: {
    flex: 1,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.full,
    backgroundColor: colors.bgCanvas,
    color: colors.textPrimary,
  },
  send: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.bgBrand,
  },
  sendDisabled: { backgroundColor: colors.bgDisabled },
})
