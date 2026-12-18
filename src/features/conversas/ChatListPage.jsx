import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Clock, Lock, MessageSquare, Users } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { CommunityHeader } from '@/features/community/CommunityTabs'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import { useMyBlocks } from '@/lib/social/shared'
import {
  clubChatId,
  coachChatId,
  coachPairId,
  countUnread,
  filterBlockedMessages,
  formatListTimestamp,
  hasUnread,
  previewText,
  sortConversations,
} from '@/lib/conversas/model'
import {
  listChatDirectory,
  subscribeChatReads,
  subscribeChatSettings,
  subscribeClubLastMessage,
  subscribeCoachChatLastMessage,
  subscribeMyCoachChats,
} from '@/lib/conversas/store'
import { cn, firstName, plural } from '@/lib/utils'
import { ReplyHoursSheet } from './ReplyHoursSheet'
import './conversas.css'

const retryUnlessOffline = (count, error) => error?.code !== 'unavailable' && count < 2

function pickLastVisible(messages, blockedSet) {
  const visible = filterBlockedMessages(messages, blockedSet)
  return visible[0] ?? null
}

function buildPreview(last, myUid, isGroup) {
  if (!last?.text) return null
  const excerpt = previewText(last.text, 90)
  if (last.authorUid === myUid) return `Você: ${excerpt}`
  if (isGroup) {
    const author = firstName(last.authorName) || 'Membro'
    return `${author}: ${excerpt}`
  }
  return excerpt
}

function ReplyHoursCard({ replyHours, loading, onEdit }) {
  return (
    <section
      aria-label="Horário de resposta"
      className="jf-surface mb-6 rounded-3xl p-4"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/[0.12] text-primary">
          <Clock className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1 text-[15px] font-semibold text-foreground">
          Horário de resposta
        </p>
        <Button type="button" variant="secondary" size="sm" onClick={onEdit} className="shrink-0">
          {replyHours ? 'Editar' : 'Definir'}
        </Button>
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
        {loading
          ? 'Carregando seu horário'
          : replyHours || 'Não definido. Alunos veem que você responde quando puder.'}
      </p>
    </section>
  )
}

function ConversationRow({ item, nowMs }) {
  const timeText = formatListTimestamp(item.lastMessageAtMs, nowMs)

  return (
    <li>
      <Link
        to={`/comunidade/conversas/${item.chatId}`}
        data-chat-id={item.chatId}
        data-unread={item.unread ? 'true' : 'false'}
        className="jf-press flex min-h-[4.75rem] items-center gap-3.5 px-4 py-3.5 transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
      >
        {item.kind === 'turma' ? (
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/[0.12] text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.22)]">
            <Users className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
        ) : (
          <Avatar name={item.title} photoURL={item.photoURL} className="size-12" />
        )}

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'min-w-0 truncate text-[16px] leading-snug',
                item.unread ? 'font-bold text-foreground' : 'font-semibold text-foreground',
              )}
            >
              {item.title}
            </span>
            {timeText && (
              <span
                className={cn(
                  'jf-tabular shrink-0 text-[12px]',
                  item.unread ? 'font-semibold text-primary' : 'text-muted-foreground',
                )}
              >
                {timeText}
              </span>
            )}
          </span>

          <span className="mt-0.5 flex items-center gap-2">
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-[14px] leading-snug',
                item.unread ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
            >
              {item.preview || (item.readOnly ? 'Histórico encerrado' : 'Nenhuma mensagem ainda')}
            </span>
            {item.readOnly && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Lock className="size-3" aria-hidden="true" />
                Só leitura
              </span>
            )}
            {item.unread && (
              <span className="inline-flex shrink-0 items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-primary" aria-hidden="true" />
                <span className="sr-only">Não lida</span>
              </span>
            )}
          </span>
        </span>

        <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
      </Link>
    </li>
  )
}

function ConversationSection({ id, title, items, nowMs, mutedTitle = false }) {
  if (!items.length) return null
  return (
    <section aria-labelledby={id} className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2
          id={id}
          className={cn(
            'jf-display text-[1.625rem]',
            mutedTitle && 'text-muted-foreground',
          )}
        >
          {title}
        </h2>
        <span className="jf-tabular text-[13px] text-muted-foreground">
          {plural(items.length, 'conversa', 'conversas')}
        </span>
      </div>
      <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
        {items.map((item) => (
          <ConversationRow key={item.chatId} item={item} nowMs={nowMs} />
        ))}
      </ul>
    </section>
  )
}

export function ChatListPage() {
  const { user, role } = useAuth()
  const uid = user.uid
  const isPersonal = role === 'personal'

  const directoryQuery = useQuery({
    queryKey: ['conversas-directory', uid, role],
    queryFn: () => listChatDirectory(uid, role),
    enabled: Boolean(uid),
    retry: retryUnlessOffline,
  })

  const blocksQuery = useMyBlocks(uid)
  const blockedSet = blocksQuery.data
  const hasBlocks = Boolean(blockedSet && blockedSet.size > 0)

  const [readsMap, setReadsMap] = useState({})
  const [coachChatsMap, setCoachChatsMap] = useState(() => new Map())
  const [clubLastMap, setClubLastMap] = useState(() => new Map())
  const [coachFallbackMap, setCoachFallbackMap] = useState(() => new Map())
  const [replyHours, setReplyHours] = useState('')
  const [replyHoursLoaded, setReplyHoursLoaded] = useState(!isPersonal)
  const [hoursOpen, setHoursOpen] = useState(false)
  const [notice, setNotice] = useState(null)
  const [nowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!uid) return undefined
    return subscribeChatReads(uid, setReadsMap)
  }, [uid])

  useEffect(() => {
    if (!uid) return undefined
    return subscribeMyCoachChats(uid, role, setCoachChatsMap)
  }, [uid, role])

  useEffect(() => {
    if (!uid || !isPersonal) return undefined
    return subscribeChatSettings(uid, (text) => {
      setReplyHours(text)
      setReplyHoursLoaded(true)
    })
  }, [uid, isPersonal])

  const memberships = useMemo(() => directoryQuery.data?.memberships ?? [], [directoryQuery.data])
  const coachLinks = useMemo(() => directoryQuery.data?.coachLinks ?? [], [directoryQuery.data])
  const studentLinks = useMemo(() => directoryQuery.data?.studentLinks ?? [], [directoryQuery.data])

  const clubIdsKey = useMemo(
    () => memberships.map((m) => m.clubId).filter(Boolean).sort().join('|'),
    [memberships],
  )

  useEffect(() => {
    if (!clubIdsKey) return undefined
    const ids = clubIdsKey.split('|')
    const unsubs = ids.map((clubId) =>
      subscribeClubLastMessage(clubId, hasBlocks, (messages) => {
        setClubLastMap((prev) => {
          const next = new Map(prev)
          next.set(clubId, messages)
          return next
        })
      }),
    )
    return () => {
      for (const unsub of unsubs) unsub()
    }
  }, [clubIdsKey, hasBlocks])

  // Fallback para conversas privadas ativas que ainda não têm documento pai em coachChats
  // (ex.: mensagens semeadas diretamente ou criadas antes do metadado).
  const missingCoachPairsKey = useMemo(() => {
    const pairs = new Set()
    for (const link of coachLinks) {
      if (link.status === 'active') pairs.add(coachPairId(link.personalUid, uid))
    }
    for (const link of studentLinks) {
      if (link.status === 'active') pairs.add(coachPairId(uid, link.alunoId))
    }
    const missing = []
    for (const pairId of pairs) {
      const meta = coachChatsMap.get(pairId)
      if (!meta || (hasBlocks && meta.lastMessageAuthorUid && blockedSet?.has(meta.lastMessageAuthorUid))) {
        missing.push(pairId)
      }
    }
    return missing.sort().join('|')
  }, [coachLinks, studentLinks, coachChatsMap, uid, hasBlocks, blockedSet])

  useEffect(() => {
    if (!missingCoachPairsKey) return undefined
    const pairs = missingCoachPairsKey.split('|')
    const unsubs = pairs.map((pairId) =>
      subscribeCoachChatLastMessage(pairId, hasBlocks, (messages) => {
        setCoachFallbackMap((prev) => {
          const next = new Map(prev)
          next.set(pairId, messages)
          return next
        })
      }),
    )
    return () => {
      for (const unsub of unsubs) unsub()
    }
  }, [missingCoachPairsKey, hasBlocks])

  const { clubItems, coachItems, studentItems, endedItems } = useMemo(() => {
    const clubs = memberships
      .filter((m) => Boolean(m.clubId))
      .map((m) => {
        const chatId = clubChatId(m.clubId)
        const last = pickLastVisible(clubLastMap.get(m.clubId), blockedSet)
        const lastMessageAtMs = last?.atMs ?? last?.localAtMs ?? null
        return {
          chatId,
          kind: 'turma',
          title: m.clubName || 'Turma',
          photoURL: null,
          readOnly: false,
          lastMessageAtMs,
          preview: buildPreview(last, uid, true),
          unread: hasUnread({
            lastMessageAtMs,
            lastMessageAuthorUid: last?.authorUid,
            lastReadAtMs: readsMap[chatId],
            myUid: uid,
            blockedSet,
          }),
        }
      })

    function resolvePrivateLast(pairId) {
      const meta = coachChatsMap.get(pairId)
      if (meta?.lastMessageText && (!meta.lastMessageAuthorUid || !blockedSet?.has(meta.lastMessageAuthorUid))) {
        return {
          text: meta.lastMessageText,
          authorUid: meta.lastMessageAuthorUid,
          authorName: meta.lastMessageAuthorName,
          atMs: toMillis(meta.lastMessageAt),
        }
      }
      const fallback = pickLastVisible(coachFallbackMap.get(pairId), blockedSet)
      if (!fallback) return null
      return {
        text: fallback.text,
        authorUid: fallback.authorUid,
        authorName: fallback.authorName,
        atMs: fallback.atMs ?? fallback.localAtMs ?? null,
      }
    }

    const activePairIds = new Set()

    const coaches = coachLinks
      .filter((link) => link.status === 'active')
      .map((link) => {
        const pairId = coachPairId(link.personalUid, uid)
        activePairIds.add(pairId)
        const chatId = coachChatId(link.personalUid, uid)
        const last = resolvePrivateLast(pairId)
        return {
          chatId,
          kind: 'personal',
          title: link.personalName || 'Personal',
          photoURL: null,
          readOnly: false,
          lastMessageAtMs: last?.atMs ?? null,
          preview: buildPreview(last, uid, false),
          unread: hasUnread({
            lastMessageAtMs: last?.atMs ?? null,
            lastMessageAuthorUid: last?.authorUid,
            lastReadAtMs: readsMap[chatId],
            myUid: uid,
            blockedSet,
          }),
        }
      })

    const students = studentLinks
      .filter((link) => link.status === 'active')
      .map((link) => {
        const pairId = coachPairId(uid, link.alunoId)
        activePairIds.add(pairId)
        const chatId = coachChatId(uid, link.alunoId)
        const last = resolvePrivateLast(pairId)
        return {
          chatId,
          kind: 'personal',
          title: link.alunoName || 'Aluno',
          photoURL: link.alunoPhotoURL ?? null,
          readOnly: false,
          lastMessageAtMs: last?.atMs ?? null,
          preview: buildPreview(last, uid, false),
          unread: hasUnread({
            lastMessageAtMs: last?.atMs ?? null,
            lastMessageAuthorUid: last?.authorUid,
            lastReadAtMs: readsMap[chatId],
            myUid: uid,
            blockedSet,
          }),
        }
      })

    // Histórico encerrado: conversas existentes cujo vínculo foi pausado ou removido.
    const ended = []
    const seenEnded = new Set()
    for (const [pairId, meta] of coachChatsMap.entries()) {
      if (activePairIds.has(pairId) || seenEnded.has(pairId)) continue
      seenEnded.add(pairId)
      const isPersonalSide = meta.personalUid === uid
      const chatId = coachChatId(meta.personalUid, meta.alunoUid)
      const last = resolvePrivateLast(pairId)
      ended.push({
        chatId,
        kind: 'personal',
        title: isPersonalSide ? (meta.alunoName || 'Aluno') : (meta.personalName || 'Personal'),
        photoURL: null,
        readOnly: true,
        lastMessageAtMs: last?.atMs ?? null,
        preview: buildPreview(last, uid, false),
        unread: false,
      })
    }

    return {
      clubItems: sortConversations(clubs),
      coachItems: sortConversations(coaches),
      studentItems: sortConversations(students),
      endedItems: sortConversations(ended),
    }
  }, [memberships, coachLinks, studentLinks, clubLastMap, coachChatsMap, coachFallbackMap, readsMap, uid, blockedSet])

  const totalConversations = clubItems.length + coachItems.length + studentItems.length + endedItems.length
  const unreadTotal = countUnread([...clubItems, ...coachItems, ...studentItems])

  let subtitle = isPersonal
    ? 'Suas turmas e conversas com alunos.'
    : 'Turmas e conversa direta com seu personal.'
  if (unreadTotal > 0) {
    subtitle = plural(unreadTotal, 'conversa com mensagem nova.', 'conversas com mensagens novas.')
  }

  let body
  if (directoryQuery.isPending) {
    body = <LoadingLine>Carregando suas conversas</LoadingLine>
  } else if (directoryQuery.isError && totalConversations === 0) {
    body = (
      <ErrorBlock
        message={errorMessage(directoryQuery.error)}
        onRetry={() => directoryQuery.refetch()}
      />
    )
  } else if (totalConversations === 0) {
    body = (
      <EmptyState
        title="Nenhuma conversa ainda"
        art="programa"
        action={
          <>
            <Button asChild>
              <Link to="/comunidade/turma">
                <MessageSquare />
                {isPersonal ? 'Abrir Turma' : 'Ver turmas'}
              </Link>
            </Button>
            {isPersonal && (
              <Button asChild variant="secondary">
                <Link to="/alunos">Convidar aluno</Link>
              </Button>
            )}
          </>
        }
      >
        {isPersonal
          ? 'Quando você criar uma turma ou tiver alunos ativos, as conversas aparecem aqui.'
          : 'Quando você entrar em uma turma ou treinar com um personal, as conversas aparecem aqui.'}
      </EmptyState>
    )
  } else {
    body = (
      <>
        {directoryQuery.isError && (
          <ErrorBlock
            message={`Não foi possível atualizar a lista agora. ${errorMessage(directoryQuery.error)}`}
            onRetry={() => directoryQuery.refetch()}
          />
        )}
        <ConversationSection id="conversas-turmas" title="Turmas" items={clubItems} nowMs={nowMs} />
        <ConversationSection id="conversas-personal" title="Personal" items={coachItems} nowMs={nowMs} />
        <ConversationSection id="conversas-alunos" title="Alunos" items={studentItems} nowMs={nowMs} />
        <ConversationSection id="conversas-encerradas" title="Histórico encerrado" items={endedItems} nowMs={nowMs} mutedTitle />
      </>
    )
  }

  return (
    <>
      <CommunityHeader subtitle={subtitle} />

      {notice && <Notice onClose={() => setNotice(null)}>{notice}</Notice>}

      {isPersonal && (
        <ReplyHoursCard
          replyHours={replyHours}
          loading={!replyHoursLoaded}
          onEdit={() => setHoursOpen(true)}
        />
      )}

      {body}

      {isPersonal && (
        <ReplyHoursSheet
          open={hoursOpen}
          onClose={() => setHoursOpen(false)}
          uid={uid}
          currentValue={replyHours}
          onSaved={(msg) => setNotice(msg)}
        />
      )}
    </>
  )
}
