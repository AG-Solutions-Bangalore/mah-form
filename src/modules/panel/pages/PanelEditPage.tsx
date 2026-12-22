import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Loader2,
  MessageCircle,
  Minus,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Save,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  fetchPanelDetails,
  fetchPanelFunctions,
  getApiErrorMessage,
} from '@/modules/panel/api'
import { usePanelBoard } from '@/modules/panel/hooks'
import {
  INVITE_TITLE_OPTIONS,
  type CreateInvitePayload,
  type PanelEditPayload,
  type PanelFunctionOption,
  type PanelItem,
  type SendType,
} from '@/modules/panel/types'
import {
  buildInviteMessage,
  buildSendLink,
  splitMobileSlots,
} from '@/modules/panel/utils/invite'

interface PanelEditPageProps {
  /** Record being edited; omit to open the screen in create mode. */
  item?: PanelItem
  onBack: () => void
}

interface FormState {
  firstName: string
  lastName: string
  ref: string
  mobileNo1: string
  mobileNo2: string
  inviteName: string
  title: string
  functionName: string
  noOfPeople: string
  mobile1SendType: SendType
  mobile2SendType: SendType
}

const EMPTY_FORM: FormState = {
  firstName: '',
  lastName: '',
  ref: '',
  mobileNo1: '',
  mobileNo2: '',
  inviteName: '',
  title: '',
  functionName: '',
  noOfPeople: '1',
  mobile1SendType: 'whatsapp',
  mobile2SendType: 'whatsapp',
}

const FIELD_CLASS =
  'h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-60'

/** Function list cache: opening another card reuses the same options. */
let functionsCache: PanelFunctionOption[] | null = null
let functionsPromise: Promise<PanelFunctionOption[]> | null = null

function loadPanelFunctions(): Promise<PanelFunctionOption[]> {
  if (functionsCache) return Promise.resolve(functionsCache)
  if (!functionsPromise) {
    functionsPromise = fetchPanelFunctions()
      .then((options) => {
        functionsCache = options
        return options
      })
      .finally(() => {
        functionsPromise = null
      })
  }
  return functionsPromise
}

function joinInviteName(firstName: string, lastName: string): string {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(' ')
}

function toFormState(item: PanelItem): FormState {
  const fallbackSlots = splitMobileSlots(item.mobile)
  const mobileNo1 = item.mobile1 ?? fallbackSlots[0] ?? ''
  const mobileNo2 = item.mobile2 ?? fallbackSlots[1] ?? ''
  const fallbackName = joinInviteName(item.firstName, item.lastName ?? '')
  return {
    firstName: item.firstName,
    lastName: item.lastName ?? '',
    ref: item.ref ?? '',
    mobileNo1,
    mobileNo2,
    inviteName: item.inviteName ?? fallbackName,
    title: item.title ?? '',
    functionName: item.functionName ?? '',
    noOfPeople: String(item.noOfPeople ?? 1),
    mobile1SendType: item.mobile1SendType ?? 'whatsapp',
    mobile2SendType: item.mobile2SendType ?? 'whatsapp',
  }
}

function toEditPayload(form: FormState): PanelEditPayload {
  return {
    inviteName: form.inviteName.trim(),
    title: form.title,
    functionName: form.functionName.trim(),
    noOfPeople: Math.max(1, Number.parseInt(form.noOfPeople, 10) || 1),
    mobile1SendType: form.mobile1SendType,
    mobile2SendType: form.mobile2SendType,
  }
}

function toCreatePayload(form: FormState): CreateInvitePayload {
  const inviteName = form.inviteName.trim()
  return {
    firstName: inviteName,
    lastName: form.lastName.trim(),
    ref: form.ref.trim(),
    mobileNo1: form.mobileNo1.trim(),
    mobileNo2: form.mobileNo2.trim(),
    inviteName,
    title: form.title,
    functionName: form.functionName.trim(),
    noOfPeople: Math.max(1, Number.parseInt(form.noOfPeople, 10) || 1),
    mobile1SendType: form.mobile1SendType,
    mobile2SendType: form.mobile2SendType,
  }
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

function parseFunctionNames(value: string): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const part of value.split(',')) {
    const trimmed = part.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    names.push(trimmed)
  }
  return names
}

function formatFunctionNames(names: string[]): string {
  return names.join(', ')
}

/**
 * Invite form screen.
 * - Edit mode (`item` given): loads panel-get-data/{id}, edits invite_name,
 *   title, function_name, no_of_people and the two send types, saves through
 *   panel-update-data/{id} and finishes via panel-update-status/{id} (Invited).
 * - Create mode (`item` omitted): collects first_name, last_name, ref,
 *   mobile_no_1, mobile_no_2 plus the invite fields and posts to
 *   panel-create-invite.
 */
export function PanelEditPage({ item, onBack }: PanelEditPageProps) {
  const isCreate = !item
  const { saveItemData, finishInvite, createInvite } = usePanelBoard()

  const [details, setDetails] = useState<PanelItem | null>(null)
  const [isLoading, setIsLoading] = useState(!isCreate)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [detailsKey, setDetailsKey] = useState(0)

  const [form, setForm] = useState<FormState>(() =>
    item ? toFormState(item) : EMPTY_FORM,
  )
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState<'save' | 'finish' | 'create' | null>(
    null,
  )

  const [functions, setFunctions] = useState<PanelFunctionOption[] | null>(
    functionsCache,
  )
  const [functionsLoading, setFunctionsLoading] = useState(
    functionsCache === null,
  )
  const [functionsError, setFunctionsError] = useState<string | null>(null)
  const [functionsKey, setFunctionsKey] = useState(0)

  const retryDetails = useCallback(() => {
    setIsLoading(true)
    setDetailsError(null)
    setDetailsKey((key) => key + 1)
  }, [])

  const retryFunctions = useCallback(() => {
    setFunctionsLoading(true)
    setFunctionsError(null)
    setFunctionsKey((key) => key + 1)
  }, [])

  useEffect(() => {
    if (!item) return
    let active = true
    fetchPanelDetails(item.id)
      .then((data) => {
        if (!active) return
        setDetails(data)
        setForm(toFormState(data))
      })
      .catch((error) => {
        if (!active) return
        setDetailsError(getApiErrorMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [item, detailsKey])

  useEffect(() => {
    let active = true
    loadPanelFunctions()
      .then((options) => {
        if (!active) return
        setFunctions(options)
        if (options.length === 0) {
          setFunctionsError('The server returned no functions.')
        }
      })
      .catch((error) => {
        if (!active) return
        setFunctions(null)
        setFunctionsError(getApiErrorMessage(error))
      })
      .finally(() => {
        if (active) setFunctionsLoading(false)
      })
    return () => {
      active = false
    }
  }, [functionsKey])

  const sendTargets = useMemo<
    Array<{ slot: 1 | 2; mobile: string }>
  >(() => {
    if (isCreate) {
      const targets: Array<{ slot: 1 | 2; mobile: string }> = []
      const mobile1 = form.mobileNo1.trim()
      const mobile2 = form.mobileNo2.trim()
      if (mobile1) targets.push({ slot: 1, mobile: mobile1 })
      if (mobile2) targets.push({ slot: 2, mobile: mobile2 })
      return targets
    }
    const source = details ?? item
    if (source?.mobile1 || source?.mobile2) {
      const targets: Array<{ slot: 1 | 2; mobile: string }> = []
      if (source.mobile1) targets.push({ slot: 1, mobile: source.mobile1 })
      if (source.mobile2) targets.push({ slot: 2, mobile: source.mobile2 })
      return targets
    }
    return splitMobileSlots(source?.mobile, 2).map((mobile, index) => ({
      slot: index === 0 ? 1 : 2,
      mobile,
    }))
  }, [
    isCreate,
    form.mobileNo1,
    form.mobileNo2,
    details,
    item,
  ])

  const errors = useMemo(() => {
    const next: Partial<
      Record<
        'mobileNo1' | 'mobileNo2' | 'inviteName' | 'noOfPeople',
        string
      >
    > = {}
    if (isCreate) {
      const mobile1Digits = digitsOnly(form.mobileNo1)
      const mobile2Digits = digitsOnly(form.mobileNo2)
      if (!mobile1Digits && !mobile2Digits) {
        next.mobileNo1 = 'Enter mobile no. 1 or mobile no. 2.'
      } else {
        if (form.mobileNo1.trim() && mobile1Digits.length < 6) {
          next.mobileNo1 = 'Enter a valid mobile number.'
        }
        if (form.mobileNo2.trim() && mobile2Digits.length < 6) {
          next.mobileNo2 = 'Enter a valid mobile number.'
        }
      }
    }
    if (!form.inviteName.trim()) {
      next.inviteName = 'Enter the name to invite.'
    }
    const people = Number.parseInt(form.noOfPeople, 10)
    if (!Number.isFinite(people) || people < 1) {
      next.noOfPeople = 'Enter at least 1 person.'
    }
    return next
  }, [form, isCreate])
  const isValid = Object.keys(errors).length === 0
  // Finish needs at least one mobile number on the record (edit mode) or in
  // the form (create mode). Save stays allowed without a mobile.
  const hasMobile = isCreate
    ? Boolean(digitsOnly(form.mobileNo1) || digitsOnly(form.mobileNo2))
    : sendTargets.length > 0
  const canFinish = isValid && hasMobile

  const selectedFunctions = useMemo(
    () => parseFunctionNames(form.functionName),
    [form.functionName],
  )

  const functionOptions = useMemo(() => {
    const options = [...(functions ?? [])]
    const known = new Set(options.map((option) => option.name))
    for (const name of selectedFunctions) {
      if (known.has(name)) continue
      known.add(name)
      options.unshift({ id: `current-${name}`, name })
    }
    return options
  }, [functions, selectedFunctions])

  const handleToggleFunction = useCallback((name: string) => {
    setForm((current) => {
      const selected = parseFunctionNames(current.functionName)
      const next = selected.includes(name)
        ? selected.filter((entry) => entry !== name)
        : [...selected, name]
      return { ...current, functionName: formatFunctionNames(next) }
    })
  }, [])

  const functionsUnavailable =
    !functionsLoading && (functionsError !== null || functions === null)

  const handleSend = useCallback(
    (mobile: string, sendType: SendType) => {
      const link = buildSendLink(mobile, sendType, buildInviteMessage(form))
      if (sendType === 'whatsapp') {
        window.open(link, '_blank', 'noopener,noreferrer')
      } else {
        window.location.href = link
      }
    },
    [form],
  )

  const handlePeopleStep = useCallback((delta: -1 | 1) => {
    setForm((current) => {
      const value = Math.max(1, (Number.parseInt(current.noOfPeople, 10) || 1) + delta)
      return { ...current, noOfPeople: String(value) }
    })
  }, [])

  const peopleCount = Math.max(1, Number.parseInt(form.noOfPeople, 10) || 1)

  const submit = useCallback(
    async (mode: 'save' | 'finish' | 'create') => {
      setAttempted(true)
      const allowed =
        mode === 'finish' || mode === 'create' ? canFinish : isValid
      if (!allowed || saving !== null) return

      if (mode === 'create') {
        const payload = toCreatePayload(form)
        setSaving('create')
        const result = await createInvite(payload)
        setSaving(null)
        if (!result.ok) return
        toast.success(`${payload.inviteName} created`)
        onBack()
        return
      }

      if (!item) return
      const payload = toEditPayload(form)
      setSaving(mode)
      const result =
        mode === 'save'
          ? await saveItemData(item.id, payload)
          : await finishInvite(details ?? item, payload)
      setSaving(null)

      if (!result.ok) return
      if (mode === 'save') {
        toast.success('Invite details saved')
        return
      }
      toast.success(`${payload.inviteName} marked as Invited`)
      onBack()
    },
    [
      createInvite,
      canFinish,
      details,
      finishInvite,
      form,
      isValid,
      item,
      onBack,
      saveItemData,
      saving,
    ],
  )

  const heading = isCreate ? 'New invite' : item.name

  return (
    <main className="relative mx-auto min-h-dvh w-full max-w-xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.06),transparent_70%)]"
      />

      <header className="mb-4 flex animate-fade-down items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={saving !== null}
          aria-label="Back to the panel board"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Invite
          </p>
          <h1 className="truncate text-base font-semibold leading-tight text-foreground">
            {heading}
          </h1>
        </div>
      </header>

      {isLoading ? (
        <EditSkeleton />
      ) : detailsError ? (
        <div
          role="alert"
          className="flex animate-card-in flex-col items-center rounded-2xl border border-destructive/20 bg-card px-5 py-8 text-center shadow-sm"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-not-required-soft text-not-required">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-foreground">
            Couldn't load this invite
          </p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            {detailsError}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 h-8 gap-1.5 rounded-xl px-3 text-xs"
            onClick={retryDetails}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : (
        <Card className="animate-card-in overflow-hidden">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <Field
              label="Invite name"
              htmlFor="invite-name"
              error={attempted ? errors.inviteName : undefined}
            >
              <input
                id="invite-name"
                value={form.inviteName}
                onChange={(event) => {
                  setForm((current) => ({
                    ...current,
                    inviteName: event.target.value,
                  }))
                }}
                placeholder="Name to invite"
                autoComplete="name"
                className={FIELD_CLASS}
              />
            </Field>

            {isCreate && (
              <>
                <div className="grid items-start gap-3 sm:grid-cols-2">
                  <Field
                    label="Mobile no. 1"
                    htmlFor="invite-mobile-1"
                    error={attempted ? errors.mobileNo1 : undefined}
                    hint="Mobile 1 or Mobile 2 — at least one is required."
                  >
                    <input
                      id="invite-mobile-1"
                      type="tel"
                      inputMode="tel"
                      value={form.mobileNo1}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          mobileNo1: event.target.value,
                        }))
                      }
                      placeholder="+91 98765 43210"
                      autoComplete="off"
                      className={FIELD_CLASS}
                    />
                  </Field>
                  <Field
                    label="Mobile no. 2"
                    htmlFor="invite-mobile-2"
                    error={attempted ? errors.mobileNo2 : undefined}
                    hint="Optional if Mobile 1 is filled."
                  >
                    <input
                      id="invite-mobile-2"
                      type="tel"
                      inputMode="tel"
                      value={form.mobileNo2}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          mobileNo2: event.target.value,
                        }))
                      }
                      placeholder="+91 98765 43210"
                      autoComplete="off"
                      className={FIELD_CLASS}
                    />
                  </Field>
                </div>

                <div className="h-px bg-border/60" />
              </>
            )}

            <Field label="Title" htmlFor="invite-title">
              <div className="relative">
                <select
                  id="invite-title"
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  className={cn(FIELD_CLASS, 'appearance-none pr-9')}
                >
                  <option value="">No title</option>
                  {INVITE_TITLE_OPTIONS.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </Field>

            <Field
              label="Function"
              htmlFor="invite-function"
              hint={
                functionsUnavailable
                  ? 'Function list unavailable — separate names with commas.'
                  : 'Optional.'
              }
            >
              {functionsLoading ? (
                <Skeleton className="h-10 w-full rounded-xl" />
              ) : functionsUnavailable ? (
                <div className="flex items-center gap-1.5">
                  <input
                    id="invite-function"
                    value={form.functionName}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        functionName: event.target.value,
                      }))
                    }
                    placeholder="Function names"
                    className={FIELD_CLASS}
                  />
                  <button
                    type="button"
                    onClick={retryFunctions}
                    aria-label="Retry loading functions"
                    title="Retry loading functions"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      id="invite-function"
                      type="button"
                      title={
                        selectedFunctions.length > 0
                          ? selectedFunctions.join(', ')
                          : undefined
                      }
                      className={cn(
                        FIELD_CLASS,
                        'flex h-auto min-h-10 w-full min-w-0 items-center justify-between gap-2 overflow-hidden py-1.5 text-left',
                        selectedFunctions.length === 0 &&
                          'text-muted-foreground',
                      )}
                    >
                      <span className="max-h-28 min-w-0 flex-1 overflow-y-auto">
                        {selectedFunctions.length > 0 ? (
                          <span className="flex flex-wrap gap-1.5">
                            {selectedFunctions.map((name) => (
                              <span
                                key={name}
                                className="inline-flex max-w-full items-center rounded-md bg-invite-soft px-2 py-0.5 text-xs font-medium leading-tight text-invite break-words"
                              >
                                {name}
                              </span>
                            ))}
                          </span>
                        ) : (
                          'No function'
                        )}
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 self-center text-muted-foreground"
                        aria-hidden="true"
                      />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    collisionPadding={12}
                    className="flex w-[var(--radix-dropdown-menu-trigger-width)] min-w-44 max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0"
                  >
                    <div className="max-h-56 overflow-x-hidden overflow-y-auto p-1">
                      {functionOptions.map((option) => (
                        <DropdownMenuCheckboxItem
                          key={String(option.id)}
                          checked={selectedFunctions.includes(option.name)}
                          onCheckedChange={() =>
                            handleToggleFunction(option.name)
                          }
                          onSelect={(event) => event.preventDefault()}
                        >
                          <span className="min-w-0 truncate">{option.name}</span>
                        </DropdownMenuCheckboxItem>
                      ))}
                    </div>
                    {selectedFunctions.length > 0 && (
                      <>
                        <DropdownMenuSeparator className="m-0" />
                        <div className="p-1">
                          <DropdownMenuItem
                            className="justify-center text-muted-foreground"
                            onSelect={() =>
                              setForm((current) => ({
                                ...current,
                                functionName: '',
                              }))
                            }
                          >
                            Clear selection ({selectedFunctions.length})
                          </DropdownMenuItem>
                        </div>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </Field>

            {!isCreate && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Mobile numbers
                </p>
                {sendTargets.length === 0 ? (
                  <div className="space-y-1.5">
                    <p className="rounded-xl border border-dashed border-input bg-muted/20 px-3 py-3 text-xs leading-relaxed text-muted-foreground">
                      This record has no mobile number.
                    </p>
                    {attempted && !hasMobile && (
                      <p className="text-[11px] leading-relaxed text-destructive">
                        Mobile 1 or Mobile 2 is required to finish.
                      </p>
                    )}
                  </div>
                ) : (
                  sendTargets.map(({ slot, mobile }) => {
                    const triggerSend = (type: SendType) => {
                      setForm((current) =>
                        slot === 1
                          ? { ...current, mobile1SendType: type }
                          : { ...current, mobile2SendType: type },
                      )
                      handleSend(mobile, type)
                    }
                    return (
                      <div
                        key={slot}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/30 p-2"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2 px-1">
                          <Phone
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block text-[10px] leading-tight text-muted-foreground">
                              Mobile {slot}
                            </span>
                            <span className="block truncate text-sm tabular-nums text-foreground">
                              {mobile}
                            </span>
                          </span>
                        </span>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => triggerSend('whatsapp')}
                            aria-label={`Open WhatsApp for mobile ${slot} (${mobile})`}
                            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-invite hover:border-invite/40 hover:bg-invite-soft hover:text-invite"
                          >
                            <MessageCircle
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            WhatsApp
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => triggerSend('call')}
                            aria-label={`Call mobile ${slot} (${mobile})`}
                            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                          >
                            <PhoneCall className="size-3.5" aria-hidden="true" />
                            Call
                          </Button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/30 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="invite-people"
                className="text-xs font-medium text-muted-foreground"
              >
                People
              </label>
              <div className="flex h-9 w-fit items-center rounded-xl border border-input bg-background p-0.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => handlePeopleStep(-1)}
                  disabled={peopleCount <= 1}
                  aria-label="Decrease number of people"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40"
                >
                  <Minus className="size-3.5" aria-hidden="true" />
                </button>
                <output
                  id="invite-people"
                  aria-live="polite"
                  className="min-w-8 px-1.5 text-center text-sm font-semibold tabular-nums text-foreground"
                >
                  {peopleCount}
                </output>
                <button
                  type="button"
                  onClick={() => handlePeopleStep(1)}
                  aria-label="Increase number of people"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              {attempted && errors.noOfPeople && (
                <p className="text-[11px] leading-relaxed text-destructive">
                  {errors.noOfPeople}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {isCreate ? (
                <Button
                  type="button"
                  onClick={() => void submit('create')}
                  disabled={saving !== null}
                  className="h-9 flex-1 gap-1.5 rounded-xl px-4 text-xs sm:flex-none"
                >
                  {saving === 'create' ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Plus className="size-3.5" aria-hidden="true" />
                  )}
                  Create invite
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void submit('save')}
                    disabled={saving !== null}
                    className="h-9 flex-1 gap-1.5 rounded-xl px-3 text-xs sm:flex-none"
                  >
                    {saving === 'save' ? (
                      <Loader2
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Save className="size-3.5" aria-hidden="true" />
                    )}
                    Save
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void submit('finish')}
                    disabled={saving !== null}
                    className="h-9 flex-1 gap-1.5 rounded-xl px-3 text-xs sm:flex-none"
                  >
                    {saving === 'finish' ? (
                      <Loader2
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Check className="size-3.5" aria-hidden="true" />
                    )}
                    Finish
                  </Button>
                </>
              )}
            </div>
          </div>
        </Card>
      )}
    </main>
  )
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] leading-relaxed text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function EditSkeleton() {
  return (
    <Card className="overflow-hidden" aria-busy="true" aria-label="Loading invite">
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-border/70 bg-muted/30 px-4 py-3 sm:px-5">
        <Skeleton className="h-9 w-20 rounded-xl" />
        <Skeleton className="h-9 w-20 rounded-xl" />
      </div>
    </Card>
  )
}
