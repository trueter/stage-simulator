// The only file that knows Sentry's library. reports.ts loads it when somebody has said yes, so the page is not bigger for everyone else.
import { BrowserClient, dedupeIntegration, defaultStackParser, eventFiltersIntegration, getCurrentScope, globalHandlersIntegration, linkedErrorsIntegration, makeFetchTransport } from '@sentry/browser'
import type { ErrorEvent, ExhaustiveDataCollection } from '@sentry/browser'
import { createGate, tidy } from './reports.ts'

/** Takes out what nobody needs, whatever Sentry's library has put in. */
export function clean(event: ErrorEvent): ErrorEvent {
  for (const e of event.exception?.values ?? []) { if (e.value) e.value = tidy(e.value); for (const f of e.stacktrace?.frames ?? []) if (f.filename) f.filename = f.filename.replace(/[?#].*$/, '') }
  if (event.message) event.message = tidy(event.message)
  const { exception, message, level, tags, release, environment, event_id, timestamp, platform, sdk, debug_meta, type } = event
  return { exception, message, level, tags, release, environment, event_id, timestamp, platform, sdk, debug_meta, type }
}

export function startSentry({ address, release, environment, allows }: { address: string; release: string; environment: string; allows: () => boolean }) {
  const gate = createGate(), client = new BrowserClient({
    dsn: address, release, environment, transport: makeFetchTransport, stackParser: defaultStackParser,
    // Not the ones for sessions, clicks, addresses, language and time zone
    integrations: [eventFiltersIntegration(), globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    ignoreErrors: [/ResizeObserver loop/, /Failed to fetch|NetworkError|Load failed/], denyUrls: [/^[a-z-]*extension:\/\//],
    sendClientReports: false, enhanceFetchErrorMessages: false, maxBreadcrumbs: 0,
    // Every kind of data is named, so that the check of types fails when a newer Sentry collects something more
    dataCollection: { userInfo: false, cookies: false, httpHeaders: { request: false, response: false }, httpBodies: [], urlQueryParams: false, graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false }, databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 0 } satisfies ExhaustiveDataCollection,
    beforeSend: event => { const one = event.exception?.values?.at(-1); return allows() && gate(`${one?.type} ${one?.value} ${event.message}`) ? clean(event) : null },
  })
  const scope = getCurrentScope(); scope.setClient(client); client.init()
  return {
    tag: (tags: Record<string, string>) => { scope.setTags(tags) },
    report: (error: unknown) => { scope.captureException(error) },
    stop: async () => { scope.setClient(undefined); await client.close(0) },
  }
}
