import { AbortSignal } from 'bare-abort-controller'
import Buffer, { BufferEncoding } from 'bare-buffer'
import { Readable, ReadableOptions, Writable, WritableOptions, Duplex } from 'bare-stream'

declare const constants: {
  type: { REQUEST: 1; RESPONSE: 2; STREAM: 3; CANCEL: 4 }
  stream: {
    OPEN: number
    CLOSE: number
    PAUSE: number
    RESUME: number
    DATA: number
    END: number
    DESTROY: number
    ERROR: number
    REQUEST: number
    RESPONSE: number
  }
}

interface RPCIncomingEvent {
  readonly rpc: RPC
  /** The command that the request was created with. A command is a unique number. */
  readonly command: number
  /** The data buffer sent with the request. */
  readonly data: Buffer | null
  /**
   * Aborted when the connection ends while the event is still being handled, with the error it
   * ended with.
   */
  readonly signal: AbortSignal
}

declare class RPCIncomingEvent {
  /**
   * @param rpc - The `RPC` instance the event arrived on.
   * @param command - The command number the event was sent with.
   * @param data - The payload buffer sent with the event.
   */
  constructor(rpc: RPC, command: number, data: Buffer)
}

interface RPCIncomingRequest {
  readonly rpc: RPC
  readonly id: number
  readonly command: number
  readonly data: Buffer | null
  /** A boolean for whether the request has been sent. */
  readonly sent: boolean
  /** A boolean for whether the request has received a reply. */
  readonly received: boolean
  /**
   * Aborted when the remote end cancels the request, with the error it cancelled with, or when the
   * connection ends, with the error it ended with.
   */
  readonly signal: AbortSignal

  /**
   * Send a reply to the request. `data` may be a buffer or a string encoded using `encoding`.
   * @param data - The payload to send: a `Buffer`, or a string encoded using `encoding`. Omit to
   * send no data. Once the remote end has cancelled the request, nothing is sent.
   * @param encoding - The encoding used when `data` is a string (defaults to `utf8`).
   * @throws {ALREADY_SENT} a response has already been sent for this request.
   */
  reply(data?: Buffer | string | null, encoding?: BufferEncoding): void

  /**
   * Create a [`Writable`](https://github.com/mafintosh/streamx#writable-stream) stream for sending
   * the streamed reply to the request.
   * @param opts - Options for the returned
   * [`Writable`](https://github.com/mafintosh/streamx#writable-stream) stream.
   * @throws {ALREADY_SENT} a response has already been sent for this request.
   */
  createResponseStream(opts?: WritableOptions): RPCOutgoingStream
  /**
   * Create a [`Readable`](https://github.com/mafintosh/streamx#readable-stream) stream for
   * receiving the request's streamed data.
   * @param opts - Options for the returned
   * [`Readable`](https://github.com/mafintosh/streamx#readable-stream) stream.
   * @throws {ALREADY_RECEIVED} the request has already been received.
   */
  createRequestStream(opts?: ReadableOptions): RPCIncomingStream
}

declare class RPCIncomingRequest {
  /**
   * @param rpc - The `RPC` instance the request arrived on.
   * @param id - The request id, used to correlate the reply with the request.
   * @param command - The command number the request was sent with.
   * @param data - The payload buffer sent with the request.
   */
  constructor(rpc: RPC, id: number, command: number, data: Buffer)
}

interface RPCOutgoingEvent {
  readonly rpc: RPC
  readonly command: number
  readonly sent: boolean

  /**
   * @param data - The payload to send: a `Buffer`, or a string encoded using `encoding`. Omit to
   * send no data.
   * @param encoding - The encoding used when `data` is a string (defaults to `utf8`).
   * @throws {ALREADY_SENT} the event has already been sent.
   */
  send(data?: Buffer | string | null, encoding?: BufferEncoding): void
}

declare class RPCOutgoingEvent {
  /**
   * @param rpc - The `RPC` instance to send the event on.
   * @param command - The command number to send.
   */
  constructor(rpc: RPC, command: number)
}

interface RPCOutgoingRequest {
  readonly rpc: RPC
  readonly id: number
  readonly command: number
  readonly sent: boolean
  readonly received: boolean

  /**
   * @param data - The payload to send: a `Buffer`, or a string encoded using `encoding`. Omit to
   * send no data.
   * @param encoding - The encoding used when `data` is a string (defaults to `utf8`).
   * @throws {ALREADY_SENT} the request has already been sent.
   */
  send(data?: Buffer | string | null, encoding?: BufferEncoding): void

  /**
   * Await the reply from the remote end to the request. `encoding` can be defined for decoding the
   * response `data` buffer back into a string.
   * @param encoding - If given, decodes the reply payload to a string using this encoding; omit to
   * receive the raw `Buffer`.
   * @returns a promise that resolves with the remote end's reply payload, or rejects with the
   * channel's teardown error if it closes before a reply arrives. If the remote end replies with a
   * stream, the promise rejects with an error whose code is `UNEXPECTED_STREAM`, the remote end's
   * stream is destroyed, and the connection stays open.
   * @throws {ALREADY_RECEIVED} a reply is already being received for this request.
   */
  reply(encoding?: BufferEncoding): Promise<Buffer | string | null>

  /**
   * Create a [`Writable`](https://github.com/mafintosh/streamx#writable-stream) stream for sending
   * data with the request.
   * @param opts - Options for the returned
   * [`Writable`](https://github.com/mafintosh/streamx#writable-stream) stream.
   * @throws {ALREADY_SENT} the request has already been sent.
   */
  createRequestStream(opts?: WritableOptions): RPCOutgoingStream
  /**
   * Cancel the request. The reply rejects with `reason`, the streams of the request are destroyed
   * with it, and the remote end is told to stop handling the request. Does nothing once the request
   * has finished, which it has once its answer has arrived, even while its request stream is open.
   * @param reason - The error to cancel with (defaults to an `RPCError` with the code `CANCELLED`).
   * If it has no `code`, the remote end receives the code `TIMEOUT` when it is a `TimeoutError` and
   * `CANCELLED` otherwise.
   */
  cancel(reason?: unknown): void
  /**
   * Create a [`Readable`](https://github.com/mafintosh/streamx#readable-stream) stream for
   * receiving data in reply to the request. If the remote end replies without a stream, the reply
   * arrives as a single chunk, unless it is empty, and the stream then ends.
   * @param opts - Options for the returned
   * [`Readable`](https://github.com/mafintosh/streamx#readable-stream) stream.
   * @throws {ALREADY_RECEIVED} the response has already been received.
   */
  createResponseStream(opts?: ReadableOptions): RPCIncomingStream
}

declare class RPCOutgoingRequest {
  /**
   * @param rpc - The `RPC` instance to send the request on.
   * @param id - The request id, used to correlate the reply with the request.
   * @param command - The command number to send.
   */
  constructor(rpc: RPC, id: number, command: number)
}

declare class RPCIncomingStream extends Readable {
  /**
   * @param rpc - The `RPC` instance the stream belongs to.
   * @param request - The request the stream carries data for.
   * @param type - Whether the stream carries the request body (`constants.type.REQUEST`) or the
   * response body (`constants.type.RESPONSE`).
   * @param opts - Options for the underlying
   * [`Readable`](https://github.com/mafintosh/streamx#readable-stream) stream.
   */
  constructor(
    rpc: RPC,
    request: RPCIncomingRequest | RPCOutgoingRequest,
    type: typeof constants.type.REQUEST | typeof constants.type.RESPONSE,
    opts?: ReadableOptions
  )
}

declare class RPCOutgoingStream extends Writable {
  /**
   * @param rpc - The `RPC` instance the stream belongs to.
   * @param request - The request the stream carries data for.
   * @param type - Whether the stream carries the request body (`constants.type.REQUEST`) or the
   * response body (`constants.type.RESPONSE`).
   * @param opts - Options for the underlying
   * [`Writable`](https://github.com/mafintosh/streamx#writable-stream) stream.
   */
  constructor(
    rpc: RPC,
    request: RPCIncomingRequest | RPCOutgoingRequest,
    type: typeof constants.type.REQUEST | typeof constants.type.RESPONSE,
    opts?: WritableOptions
  )
}

/** A [`compact-encoding`](https://github.com/holepunchto/compact-encoding) encoding, such as `c.raw`. */
interface RPCValueEncoding {
  preencode(state: unknown, value: unknown): void
  encode(state: unknown, value: unknown): void
  decode(state: unknown): unknown
}

interface RPCCommandRouterOptions {
  /** The encoding of request and response data for commands that set none (defaults to `c.raw`). */
  valueEncoding?: RPCValueEncoding
}

interface RPCRespondOptions {
  /** The encoding of both the request and the response data. */
  valueEncoding?: RPCValueEncoding
  /** The encoding to decode the request data with, or `null` to pass the raw buffer. */
  requestEncoding?: RPCValueEncoding | null
  /** The encoding to encode the response data with, or `null` to reply with the value as is. */
  responseEncoding?: RPCValueEncoding | null
}

/**
 * @param req - The incoming request. For an event, this is an `RPCIncomingEvent`.
 * @param data - The request data, decoded with the request encoding of the command.
 * @returns the response data, encoded with the response encoding of the command and sent as the
 * reply unless the handler has already replied. For an event, the return value is ignored and
 * nothing is sent.
 */
type RPCRequestHandler = (req: RPCIncomingRequest, data: any) => unknown

interface RPCCommandRouter {
  /**
   * Answer requests for `command` with `onrequest`, in place of any handler registered before.
   * Events for `command` are also passed to `onrequest`, but are never answered. A request for a
   * command with no handler is answered with an error whose code is `UNKNOWN_COMMAND`, and an event
   * for such a command is dropped.
   * @param command - The command number to answer.
   * @param opts - The encodings of the command.
   * @param onrequest - The handler of the requests.
   */
  respond(command: number, onrequest: RPCRequestHandler): void
  respond(command: number, opts: RPCRespondOptions, onrequest: RPCRequestHandler): void

  /**
   * Pass a request or event to the handler registered for its command, as `RPC` does with a router
   * given as `onrequest`. Use it to route from a function of your own, such as one that picks
   * between routers.
   * @param req - The incoming request or event.
   * @returns a promise that resolves once the handler has finished and the request is answered, or
   * rejects with what the handler threw, or with an error whose code is `UNKNOWN_COMMAND` for a
   * request with no handler.
   */
  route(req: RPCIncomingRequest | RPCIncomingEvent): Promise<void>
}

declare class RPCCommandRouter {
  /**
   * @param opts - The default encodings of the commands.
   */
  constructor(opts?: RPCCommandRouterOptions)
}

interface RPCOptions {
  /**
   * The largest frame to accept from the remote end, in bytes, counting the 4-byte length prefix. A
   * larger frame fails the connection with `FRAME_TOO_LARGE` as soon as its length prefix arrives.
   * Defaults to 16 MiB.
   */
  maxFrameSize?: number
  /**
   * The most data, in bytes, that one incoming stream may hold before it is read. A remote end that
   * keeps sending past this limit, rather than stop when asked to pause, fails the connection with
   * `STREAM_OVERFLOW`. Defaults to 16 MiB.
   */
  maxBufferedBytes?: number
}

interface RPCRequestOptions {
  /**
   * Cancels the request with the reason of the signal when it aborts. If the reason has no `code`,
   * the remote end receives the code `TIMEOUT` when it is a `TimeoutError`, as from
   * `AbortSignal.timeout()`, and `CANCELLED` otherwise.
   */
  signal?: AbortSignal
  /**
   * Cancels the request with an `RPCError` with the code `TIMEOUT` if its answer has not arrived
   * this many milliseconds after it is sent. Defaults to no timeout.
   */
  timeout?: number
}

interface RPC {
  /**
   * Whether there are no requests or responses currently in flight. Useful for determining when it
   * is safe to tear down the underlying stream.
   */
  readonly idle: boolean

  /**
   * @param command - A unique number identifying the event; the remote end differentiates events by
   * it.
   * @returns an `RPCOutgoingEvent`; call `send()` on it to dispatch the one-way event.
   */
  event(command: number): RPCOutgoingEvent
  /**
   * @param command - A unique number identifying the request; the remote end differentiates
   * requests by it.
   * @param opts - Options for cancelling the request.
   * @returns an `RPCOutgoingRequest`; call `send()` on it to dispatch the request and `await
   * reply()` for the response.
   */
  request(command: number, opts?: RPCRequestOptions): RPCOutgoingRequest
}

declare class RPC {
  /**
   * @param stream - The duplex stream to frame RPC messages over, such as a pipe or socket.
   * @param onrequest - Callback run for each incoming request or event, receiving an
   * `RPCIncomingRequest` (or `RPCIncomingEvent`) to inspect and `reply()` to, or an
   * `RPCCommandRouter` that answers each request with the handler of its command. If it throws, the
   * request is answered with the error, or, if it has already created a response stream, that
   * stream is destroyed with the error. If it has already replied, nothing more is sent. If
   * omitted, every request is answered with an error whose code is `UNKNOWN_COMMAND` and every
   * event is dropped.
   * @param opts - Options for the connection.
   *
   * The remote end is not trusted to send valid frames. A frame that is too large, cannot be
   * decoded, or breaks the protocol fails the connection, and so does a stream that holds more
   * unread data than `maxBufferedBytes`: `stream` is destroyed with an `RPCError` whose code is
   * `FRAME_TOO_LARGE`, `UNKNOWN_MESSAGE`, `INVALID_MESSAGE` or `STREAM_OVERFLOW`, and every request
   * and stream in flight is rejected or destroyed with it. A frame that refers to a request or stream
   * that has already finished, or that was never known, is ignored.
   */
  constructor(
    stream: Duplex,
    onrequest?: ((req: RPCIncomingRequest) => void | Promise<void>) | RPCCommandRouter | null,
    opts?: RPCOptions
  )
}

/**
 * Create an RPC instance using a duplex `stream`. `onrequest` is an optional callback run when a
 * remote request is received. This is where processing and responding to an RPC request happens.
 * `onrequest` receives a `RPCIncomingRequest` as an argument.
 */
declare namespace RPC {
  export {
    type RPCIncomingEvent as IncomingEvent,
    type RPCOutgoingEvent as OutgoingEvent,
    type RPCIncomingRequest as IncomingRequest,
    type RPCOutgoingRequest as OutgoingRequest,
    type RPCIncomingStream as IncomingStream,
    type RPCOutgoingStream as OutgoingStream,
    RPCCommandRouter as CommandRouter,
    type RPCCommandRouterOptions as CommandRouterOptions,
    type RPCRespondOptions as RespondOptions,
    type RPCRequestOptions as RequestOptions,
    type RPCRequestHandler as RequestHandler,
    type RPCValueEncoding as ValueEncoding,
    type RPCOptions as Options
  }
}

export = RPC
