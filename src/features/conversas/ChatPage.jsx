import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ChevronLeft,
  Clock,
  Lock,
  MoreHorizontal,
  SendHorizontal,
  Users,
} from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { useMyBlocks } from '@/lib/social/shared'
import {
  MESSAGE_MAX,
  NO_PUSH_NOTICE,
  canDeleteMessage,
  canReportMessage,
  cleanMessageText,
  filterBlockedMessages,
  groupMessages,
  mergeMessages,
  messageDocPath,
  nextReadTimestamp,
  parseChatId,
  replyHoursLabel,
  validateMessageText,
} from '@/lib/conversas/model'
import {
  deleteChatMessage,
  loadChatContext,
  loadOlderMessages,
  markChatRead,
  sendChatMessage,
  subscribeChatReads,
  subscribeChatSettings,
  subscribeLatestMessages,
} from '@/lib/conversas/store'
import { useOnline } from '@/lib/use-online'
import { cn } from '@/lib/utils'
import { MessageActionsSheet } from './MessageActionsSheet'
import { ReplyHoursSheet } from './ReplyHoursSheet'
import './conversas.css'

const retryUnlessDeniedOrOffline = (count, error) =>
  error?.code !== 'permission-denied' &&
  error?.code !== 'not-found' &&
  error?.code !== 'unavailable' &&
  count < 2

function bubbleCorners(isOwn, isFirst, isLast) {
  if (isFirst && isLast) return 'rounded-2xl'
  if (isOwn) {
    if (isFirst) return 'rounded-2xl rounded-br-md'
    if (isLast) return 'rounded-2xl rounded-tr-md'
    return 'rounded-2xl rounded-r-md'
  }
  if (isFirst) return 'rounded-2xl rounded-bl-md'
  if (isLast) return 'rounded-2xl rounded-tl-md'
  return 'rounded-2xl rounded-l-md'
}

function ChatTopBar({ context, replyHours, canEditHours, onEditHours }) {
  return (
    <header className="sticky top-16 z-20 -mx-5 border-b border-border/60 bg-background">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <Button asChild variant="ghost" size="icon" aria-label="Voltar para Conversas" className="shrink-0">
          <Link to="/comunidade/conversas">
            <ChevronLeft />
          </Link>
        </Button>

        {context.kind === 'turma' ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/[0.12] text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.22)]">
            <Users className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </span>
        ) : (
          <Avatar name={context.title} photoURL={context.otherPhotoURL} className="size-10 text-xs" />
        )}

        <div className="min-w-0 flex-1 pl-0.5">
          <h1 className="jf-display truncate text-[1.5rem] leading-tight text-foreground">
            {context.title}
          </h1>
          <p className="truncate text-[12px] text-muted-foreground">{context.subtitle}</p>
        </div>
      </div>

      {!context.readOnly && (
        <section
          aria-label="Horário de resposta"
          className="border-t border-border/50 bg-card/70 px-5 py-2.5"
        >
          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium leading-snug text-foreground">
                {replyHoursLabel(replyHours, context.personalName)}
              </p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{NO_PUSH_NOTICE}</p>
            </div>
            {canEditHours && (
              <button
                type="button"
                onClick={onEditHours}
                className="jf-press -mr-1.5 -mt-1 min-h-9 shrink-0 rounded-lg px-2.5 text-[13px] font-semibold text-primary hover:bg-primary/[0.1]"
              >
                {replyHours ? 'Editar' : 'Definir'}
              </button>
            )}
          </div>
        </section>
      )}
    </header>
  )
}

function MessageBubble({
  message,
  isOwn,
  showAuthorName,
  hasActions,
  onOpenActions,
}) {
  const pressTimerRef = useRef(null)
  const startPosRef = useRef(null)

  function cancelPress() {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
    startPosRef.current = null
  }

  function handlePointerDown(event) {
    if (!hasActions || event.button !== 0) return
    startPosRef.current = { x: event.clientX, y: event.clientY }
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null
      onOpenActions(message)
    }, 480)
  }

  function handlePointerMove(event) {
    if (!pressTimerRef.current || !startPosRef.current) return
    const dx = Math.abs(event.clientX - startPosRef.current.x)
    const dy = Math.abs(event.clientY - startPosRef.current.y)
    if (dx > 8 || dy > 8) cancelPress()
  }

  const corners = bubbleCorners(isOwn, message.isFirstInGroup, message.isLastInGroup)

  return (
    <div
      data-message-id={message.id}
      data-pending={message.pending ? 'true' : 'false'}
      className={cn(
        'jf-msg-row flex items-end gap-1',
        isOwn ? 'flex-row-reverse' : 'flex-row',
      )}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(event) => {
          if (!hasActions) return
          event.preventDefault()
          onOpenActions(message)
        }}
        data-pending={message.pending ? 'true' : 'false'}
        className={cn(
          'max-w-full px-3.5 py-2.5',
          corners,
          isOwn ? 'jf-bubble-own text-foreground' : 'jf-bubble-other text-foreground',
        )}
      >
        {showAuthorName && (
          <p className="mb-1 text-[12px] font-semibold leading-tight text-primary">
            {message.authorName}
          </p>
        )}
        <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.45] text-foreground">
          {message.text}
        </p>
        {(message.isLastInGroup || message.pending) && (
          <div
            className={cn(
              'mt-1 flex items-center gap-1.5 text-[11px] leading-none',
              isOwn ? 'justify-end text-[hsl(41_55%_76%)]' : 'justify-end text-muted-foreground',
            )}
          >
            {message.pending ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <Clock className="size-3" strokeWidth={2} aria-hidden="true" />
                Pendente
              </span>
            ) : (
              <time className="jf-tabular">{message.timeLabel}</time>
            )}
          </div>
        )}
      </div>

      {hasActions && (
        <button
          type="button"
          aria-label={`Opções da mensagem de ${message.authorName}`}
          onClick={() => onOpenActions(message)}
          className="jf-msg-trigger grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:opacity-100"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function ChatComposer({ onSend, sending, error, onClearError }) {
  const [draft, setDraft] = useState('')
  const textareaRef = useRef(null)

  const cleaned = cleanMessageText(draft)
  const overLimit = cleaned.length > MESSAGE_MAX
  const showCounter = cleaned.length >= 800
  const canSend = cleaned.length > 0 && !overLimit && !sending

  function resizeTextarea(el) {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
  }

  async function submit() {
    const problem = validateMessageText(draft)
    if (problem) return
    const textToSend = draft
    const ok = await onSend(textToSend)
    if (ok) {
      setDraft('')
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
        textareaRef.current.focus()
      }
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (canSend) submit()
    }
  }

  return (
    <div className="jf-chat-composer-bar jf-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border/60">
      <div className="mx-auto w-full max-w-[720px] px-4 pt-2.5">
        {error && (
          <div className="mb-2">
            <ErrorLine>{error}</ErrorLine>
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (canSend) submit()
          }}
          className="flex items-end gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <label htmlFor="chat-composer" className="sr-only">
              Escreva uma mensagem
            </label>
            <textarea
              ref={textareaRef}
              id="chat-composer"
              rows={1}
              placeholder="Escreva uma mensagem"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                resizeTextarea(event.target)
                if (error) onClearError?.()
              }}
              onKeyDown={handleKeyDown}
              aria-invalid={overLimit}
              className={cn(
                'jf-chat-noscrollbar block max-h-32 min-h-[2.875rem] w-full resize-none rounded-2xl bg-card px-4 py-2.5 text-[15px] leading-relaxed text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none',
                overLimit && 'shadow-[inset_0_0_0_1px_hsl(var(--destructive))]',
              )}
            />
            {showCounter && (
              <span
                className={cn(
                  'jf-tabular pointer-events-none absolute bottom-1.5 right-3 text-[11px] font-medium',
                  overLimit ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {cleaned.length}/{MESSAGE_MAX}
              </span>
            )}
          </div>

          <Button
            type="submit"
            size="icon"
            disabled={!canSend}
            aria-label="Enviar mensagem"
            className="size-[2.875rem] shrink-0 rounded-2xl"
          >
            {sending ? <Spinner className="size-4 text-primary-foreground" /> : <SendHorizontal className="size-5" />}
          </Button>
        </form>
      </div>
    </div>
  )
}

function ReadOnlyFooter() {
  return (
    <div className="jf-chat-composer-bar jf-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border/60">
      <div className="mx-auto flex w-full max-w-[720px] items-center gap-2.5 px-5 pt-3 text-sm text-muted-foreground">
        <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p>Vínculo encerrado. Você pode ler o histórico, mas não enviar novas mensagens.</p>
      </div>
    </div>
  )
}

function ChatRoom({ parsed, context, myUid, profile, userEmail, role }) {
  const online = useOnline()
  const blocksQuery = useMyBlocks(myUid)
  const blockedSet = blocksQuery.data

  const [liveMessages, setLiveMessages] = useState([])
  const [olderMessages, setOlderMessages] = useState([])
  const [liveReady, setLiveReady] = useState(false)
  const [liveFromServer, setLiveFromServer] = useState(false)
  const [liveError, setLiveError] = useState(null)
  const [olderCursor, setOlderCursor] = useState(null)
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState(null)
  const [readsMap, setReadsMap] = useState({})
  const [replyHours, setReplyHours] = useState('')
  const [hoursOpen, setHoursOpen] = useState(false)
  const [selectedMsg, setSelectedMsg] = useState(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [showJumpDown, setShowJumpDown] = useState(false)

  const initializedScrollRef = useRef(false)
  const serverScrolledRef = useRef(false)
  const prevCountRef = useRef(0)
  const pendingScrollRestoreRef = useRef(null)
  const hasPaginatedRef = useRef(false)
  const readsMapRef = useRef(readsMap)

  useEffect(() => {
    readsMapRef.current = readsMap
  }, [readsMap])

  useEffect(() => {
    return subscribeChatReads(myUid, setReadsMap)
  }, [myUid])

  useEffect(() => {
    return subscribeChatSettings(context.personalUid, setReplyHours)
  }, [context.personalUid])

  useEffect(() => {
    hasPaginatedRef.current = false
    initializedScrollRef.current = false
    serverScrolledRef.current = false
    let hadServerSnapshot = false
    let prevLiveIds = new Set()
    return subscribeLatestMessages(
      parsed.collectionPath,
      ({ messages, oldestSnap, hasMore, fromCache }) => {
        if (hadServerSnapshot && messages.length > 0) {
          const newest = messages.at(-1)
          const isNew = newest && !prevLiveIds.has(newest.id)
          if (isNew && newest.authorUid !== myUid) {
            const distanceFromBottom =
              document.documentElement.scrollHeight - window.scrollY - window.innerHeight
            if (distanceFromBottom >= 180) setShowJumpDown(true)
          }
        }
        if (!fromCache) {
          hadServerSnapshot = true
          setLiveFromServer(true)
        }
        prevLiveIds = new Set(messages.map((m) => m.id))
        setLiveMessages(messages)
        setLiveReady(true)
        setLiveError(null)
        // Atualiza o cursor da paginação enquanto o usuário ainda não pediu páginas anteriores
        // (evita travar no snapshot inicial vindo do cache com menos de 50 mensagens).
        if (!hasPaginatedRef.current) {
          setOlderCursor(oldestSnap)
          setHasOlder(hasMore)
        }
      },
      (err) => {
        setLiveReady(true)
        setLiveError(err)
      },
    )
  }, [parsed.collectionPath, myUid])

  useEffect(() => {
    if (!showJumpDown) return undefined
    function handleScroll() {
      const distanceFromBottom =
        document.documentElement.scrollHeight - window.scrollY - window.innerHeight
      if (distanceFromBottom < 140) setShowJumpDown(false)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [showJumpDown])

  const allMessages = useMemo(
    () => mergeMessages(olderMessages, liveMessages),
    [olderMessages, liveMessages],
  )

  const visibleMessages = useMemo(
    () => filterBlockedMessages(allMessages, blockedSet),
    [allMessages, blockedSet],
  )

  const [nowMs] = useState(() => Date.now())
  const daySections = useMemo(
    () => groupMessages(visibleMessages, { myUid, nowMs }),
    [visibleMessages, myUid, nowMs],
  )

  // Marca a conversa como lida ao abrir e quando chegam novas mensagens visíveis.
  const latestVisibleAtMs = useMemo(() => {
    for (let i = visibleMessages.length - 1; i >= 0; i -= 1) {
      const ts = visibleMessages[i].atMs
      if (ts != null) return ts
    }
    return null
  }, [visibleMessages])

  useEffect(() => {
    if (!liveReady) return
    const targetMs = nextReadTimestamp(Date.now(), latestVisibleAtMs)
    markChatRead(myUid, readsMapRef.current, parsed.chatId, targetMs)
  }, [liveReady, latestVisibleAtMs, myUid, parsed.chatId])

  const scrollToBottom = useCallback((behavior = 'auto') => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior,
    })
  }, [])

  // Mantém posição ao carregar mensagens anteriores; vai para o fim na abertura (cache e 1ª resposta
  // do servidor, vencendo o ScrollRestoration) ou quando chega mensagem nova perto do pé.
  useLayoutEffect(() => {
    if (pendingScrollRestoreRef.current != null) {
      const prevHeight = pendingScrollRestoreRef.current
      pendingScrollRestoreRef.current = null
      const delta = document.documentElement.scrollHeight - prevHeight
      if (delta > 0) window.scrollBy(0, delta)
      prevCountRef.current = visibleMessages.length
      return
    }

    if (!liveReady) return

    if (!initializedScrollRef.current) {
      initializedScrollRef.current = true
      if (liveFromServer) serverScrolledRef.current = true
      prevCountRef.current = visibleMessages.length
      requestAnimationFrame(() => scrollToBottom('auto'))
      return
    }

    if (liveFromServer && !serverScrolledRef.current) {
      serverScrolledRef.current = true
      prevCountRef.current = visibleMessages.length
      requestAnimationFrame(() => scrollToBottom('auto'))
      return
    }

    if (visibleMessages.length > prevCountRef.current) {
      const newest = visibleMessages.at(-1)
      const distanceFromBottom =
        document.documentElement.scrollHeight - window.scrollY - window.innerHeight
      if (newest?.authorUid === myUid || distanceFromBottom < 180) {
        scrollToBottom(newest?.pending ? 'auto' : 'smooth')
      }
    }
    prevCountRef.current = visibleMessages.length
  }, [visibleMessages, liveReady, liveFromServer, myUid, scrollToBottom])

  async function handleLoadOlder() {
    if (!olderCursor || loadingOlder) return
    setLoadingOlder(true)
    setOlderError(null)
    try {
      const result = await loadOlderMessages(parsed.collectionPath, olderCursor)
      hasPaginatedRef.current = true
      pendingScrollRestoreRef.current = document.documentElement.scrollHeight
      setOlderMessages((prev) => mergeMessages(result.messages, prev))
      setOlderCursor(result.cursor)
      setHasOlder(result.hasMore)
    } catch (err) {
      setOlderError(errorMessage(err))
    } finally {
      setLoadingOlder(false)
    }
  }

  async function handleSend(text) {
    setSendError(null)
    setSending(true)
    try {
      await sendChatMessage({
        parsed,
        authorUid: myUid,
        authorName: profile?.name,
        authorEmail: userEmail,
        text,
        meta: context.meta,
        online,
        onLateError: (err) => setSendError(errorMessage(err)),
      })
      return true
    } catch (err) {
      setSendError(errorMessage(err))
      return false
    } finally {
      setSending(false)
    }
  }

  async function handleDelete(message) {
    const latest = allMessages.at(-1)
    const wasLatest = latest?.id === message.id
    const fallbackLast = wasLatest
      ? [...allMessages].reverse().find((item) => item.id !== message.id && item.at != null) ?? null
      : null

    await deleteChatMessage({
      parsed,
      messageId: message.id,
      wasLatest,
      fallbackLast,
      meta: context.meta,
      online,
      onLateError: (err) => setSendError(errorMessage(err)),
    })
    setOlderMessages((prev) => prev.filter((item) => item.id !== message.id))
    setNotice('Mensagem apagada.')
  }

  const canEditHours = role === 'personal' && context.personalUid === myUid
  const isClub = context.kind === 'turma'

  return (
    <>
      <ChatTopBar
        context={context}
        replyHours={replyHours}
        canEditHours={canEditHours}
        onEditHours={() => setHoursOpen(true)}
      />

      {notice && (
        <div className="mt-3">
          <Notice onClose={() => setNotice(null)}>{notice}</Notice>
        </div>
      )}

      <div className="mt-4 min-h-[45dvh] pb-10">
        {hasOlder && (
          <div className="mb-4 flex flex-col items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loadingOlder}
              onClick={handleLoadOlder}
            >
              {loadingOlder && <Spinner className="size-4" />}
              {loadingOlder ? 'Carregando anteriores' : 'Carregar anteriores'}
            </Button>
            {olderError && <ErrorLine>{olderError}</ErrorLine>}
          </div>
        )}

        {!liveReady ? (
          <LoadingLine>Carregando mensagens</LoadingLine>
        ) : liveError && visibleMessages.length === 0 ? (
          <ErrorBlock message={errorMessage(liveError)} />
        ) : visibleMessages.length === 0 ? (
          <EmptyState
            title="Conversa aberta"
            art="historico"
            className="mt-2"
          >
            {context.readOnly
              ? 'Nenhuma mensagem registrada nesta conversa.'
              : isClub
                ? 'Mande a primeira mensagem para a turma logo abaixo.'
                : `Mande a primeira mensagem para ${context.title} logo abaixo.`}
          </EmptyState>
        ) : (
          <div role="log" aria-live="polite" aria-label="Mensagens da conversa" className="space-y-5">
            {daySections.map((section) => (
              <section key={section.dateKey} aria-label={section.label}>
                <div className="my-4 flex justify-center">
                  <span className="rounded-full bg-card px-3 py-1 text-[12px] font-medium text-muted-foreground shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.06)]">
                    {section.label}
                  </span>
                </div>

                <div className="space-y-3">
                  {section.groups.map((group) => (
                    <div
                      key={group.key}
                      className={cn(
                        'flex items-end gap-2',
                        group.isOwn ? 'justify-end' : 'justify-start',
                      )}
                    >
                      {!group.isOwn && isClub && (
                        <Avatar
                          name={group.authorName}
                          className="mb-0.5 size-7 text-[11px]"
                        />
                      )}

                      <div
                        className={cn(
                          'flex max-w-[84%] flex-col gap-1 sm:max-w-[74%]',
                          group.isOwn ? 'items-end' : 'items-start',
                        )}
                      >
                        {group.messages.map((message) => {
                          const allowDelete = canDeleteMessage(message, {
                            myUid,
                            isClubOwner: context.isClubOwner,
                            readOnly: context.readOnly,
                          })
                          const allowReport = canReportMessage(message, { myUid })
                          return (
                            <MessageBubble
                              key={message.id}
                              message={message}
                              isOwn={group.isOwn}
                              showAuthorName={!group.isOwn && isClub && message.isFirstInGroup}
                              hasActions={allowDelete || allowReport}
                              onOpenActions={setSelectedMsg}
                            />
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        <div className="h-2" />
      </div>

      {showJumpDown && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setShowJumpDown(false)
              scrollToBottom('smooth')
            }}
            className="jf-toast pointer-events-auto rounded-full shadow-lg"
          >
            <ArrowDown className="size-4 text-primary" />
            Novas mensagens
          </Button>
        </div>
      )}

      {context.readOnly ? (
        <ReadOnlyFooter />
      ) : (
        <ChatComposer
          onSend={handleSend}
          sending={sending}
          error={sendError}
          onClearError={() => setSendError(null)}
        />
      )}

      <MessageActionsSheet
        message={selectedMsg}
        messagePath={selectedMsg ? messageDocPath(parsed, selectedMsg.id) : null}
        myUid={myUid}
        canDelete={canDeleteMessage(selectedMsg, {
          myUid,
          isClubOwner: context.isClubOwner,
          readOnly: context.readOnly,
        })}
        canReport={canReportMessage(selectedMsg, { myUid })}
        onDelete={handleDelete}
        onClose={() => setSelectedMsg(null)}
        onReported={(msg) => setNotice(msg)}
      />

      {canEditHours && (
        <ReplyHoursSheet
          open={hoursOpen}
          onClose={() => setHoursOpen(false)}
          uid={myUid}
          currentValue={replyHours}
          onSaved={(msg) => setNotice(msg)}
        />
      )}
    </>
  )
}

export function ChatPage() {
  const { chatId } = useParams()
  const { user, profile, role } = useAuth()
  const uid = user.uid
  const parsed = useMemo(() => parseChatId(chatId), [chatId])

  const contextQuery = useQuery({
    queryKey: ['conversa-context', parsed?.chatId, uid],
    queryFn: () => loadChatContext(parsed, uid),
    enabled: Boolean(parsed && uid),
    retry: retryUnlessDeniedOrOffline,
  })

  if (!parsed) {
    return (
      <>
        <BackLink to="/comunidade/conversas">Conversas</BackLink>
        <EmptyState
          title="Conversa não encontrada"
          art="historico"
          className="mt-4"
          action={
            <Button asChild>
              <Link to="/comunidade/conversas">Voltar para Conversas</Link>
            </Button>
          }
        >
          Esse endereço de conversa não existe. Escolha uma conversa na sua lista.
        </EmptyState>
      </>
    )
  }

  if (contextQuery.isPending) {
    return (
      <>
        <BackLink to="/comunidade/conversas">Conversas</BackLink>
        <LoadingLine>Abrindo conversa</LoadingLine>
      </>
    )
  }

  if (contextQuery.isError) {
    const code = contextQuery.error?.code
    const denied = code === 'permission-denied'
    const missing = code === 'not-found'
    if (denied || missing) {
      return (
        <>
          <BackLink to="/comunidade/conversas">Conversas</BackLink>
          <EmptyState
            title={denied ? 'Sem acesso a esta conversa' : 'Conversa não encontrada'}
            art="historico"
            className="mt-4"
            action={
              <Button asChild>
                <Link to="/comunidade/conversas">Voltar para Conversas</Link>
              </Button>
            }
          >
            {denied
              ? 'Você precisa fazer parte desta turma ou ter vínculo com este personal para ver as mensagens.'
              : 'Essa conversa não está mais disponível.'}
          </EmptyState>
        </>
      )
    }

    return (
      <>
        <BackLink to="/comunidade/conversas">Conversas</BackLink>
        <ErrorBlock
          message={errorMessage(contextQuery.error)}
          onRetry={() => contextQuery.refetch()}
        />
      </>
    )
  }

  return (
    <ChatRoom
      key={parsed.chatId}
      parsed={parsed}
      context={contextQuery.data}
      myUid={uid}
      profile={profile}
      userEmail={user.email}
      role={role}
    />
  )
}
