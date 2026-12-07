const test = require('brittle')
const c = require('compact-encoding')
const { PassThrough } = require('bare-stream')
const IPC = require('bare-ipc')
const AbortController = require('bare-abort-controller')
const RPC = require('.')
const m = require('./lib/messages')
const { type: messageType } = require('./lib/constants')

require('./test/vectors')
require('./test/frames')

test('basic', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('ping'))

    req.reply('pong')
  })

  const req = rpc.request(42)
  req.send('ping')

  t.alike(await req.reply(), Buffer.from('pong'))
})

test('string encoding', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('ping'))

    req.reply('pong')
  })

  const req = rpc.request(42)
  req.send('cGluZw==', 'base64')

  t.alike(await req.reply('utf8'), 'pong')
})

test('empty request', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.alloc(0))

    req.reply('pong')
  })

  const req = rpc.request(42)
  req.send()

  t.alike(await req.reply(), Buffer.from('pong'))
})

test('empty response', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('ping'))

    req.reply()
  })

  const req = rpc.request(42)
  req.send('ping')

  t.alike(await req.reply(), Buffer.alloc(0))
})

test('compact encoding', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(c.decode(c.any, req.data), { hello: 'world' })

    req.reply(['hello', 'world'], c.any)
  })

  const req = rpc.request(42)
  req.send({ hello: 'world' }, c.any)

  t.alike(await req.reply(c.any), ['hello', 'world'])
})

test('request stream', async (t) => {
  t.plan(4)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)

    const stream = req.createRequestStream()
    stream
      .on('data', (data) => t.alike(data, Buffer.from('foo')))
      .on('end', () => {
        t.pass('stream ended')

        req.reply('bar')
      })
  })

  const req = rpc.request(42)

  const stream = req.createRequestStream()
  stream.end('foo')

  t.alike(await req.reply(), Buffer.from('bar'))
})

test('request stream, force destroy by initiator', async (t) => {
  t.plan(3)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)

    const stream = req.createRequestStream()
    stream.on('close', () => {
      t.pass('stream closed')

      req.reply('foo')
    })
  })

  const req = rpc.request(42)

  const stream = req.createRequestStream()

  setImmediate(() => stream.destroy())

  t.alike(await req.reply(), Buffer.from('foo'))
})

test('request stream, force destroy by initiatee', async (t) => {
  t.plan(3)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)

    const stream = req.createRequestStream()

    setImmediate(() => stream.destroy())

    req.reply('foo')
  })

  const req = rpc.request(42)

  const stream = req.createRequestStream()
  stream.on('close', () => t.pass('stream closed'))

  t.alike(await req.reply(), Buffer.from('foo'))
})

test('response stream', async (t) => {
  t.plan(4)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('foo'))

    const reply = req.createResponseStream()
    reply.end('bar')
  })

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()
  reply
    .on('data', (data) => t.alike(data, Buffer.from('bar')))
    .on('end', () => t.pass('stream ended'))
})

test('response stream, force destroy by initiator', async (t) => {
  t.plan(3)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('foo'))

    const reply = req.createResponseStream()

    setImmediate(() => reply.destroy())
  })

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()
  reply.on('close', () => t.pass('stream closed'))
})

test('response stream, force destroy by initiatee', async (t) => {
  t.plan(3)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('foo'))

    const reply = req.createResponseStream()

    reply.on('close', () => t.pass('stream closed'))
  })

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()

  setImmediate(() => reply.destroy())
})

test('request and response stream', async (t) => {
  t.plan(4)

  const rpc = new RPC(new PassThrough(), (req) => {
    const reply = req.createResponseStream()
    const stream = req.createRequestStream()

    stream
      .on('data', (data) => {
        t.alike(data, Buffer.from('foo'))
        reply.end('bar')
      })
      .on('close', () => t.pass('request stream closed'))
  })

  const req = rpc.request(42)

  const reply = req.createResponseStream()
  const stream = req.createRequestStream()

  stream.end('foo')

  reply
    .on('data', (data) => {
      t.alike(data, Buffer.from('bar'))
    })
    .on('close', () => t.pass('response stream closed'))
})

test('command router', async (t) => {
  t.plan(2)

  const router = new RPC.CommandRouter()

  router.respond(42, (req, data) => {
    t.alike(data, Buffer.from('ping'))

    return Buffer.from('pong')
  })

  const rpc = new RPC(new PassThrough(), router)

  const req = rpc.request(42)
  req.send('ping')

  t.alike(await req.reply(), Buffer.from('pong'))
})

test('command router, empty request', async (t) => {
  t.plan(2)

  const router = new RPC.CommandRouter()

  router.respond(42, (req, data) => {
    t.alike(data, Buffer.alloc(0))

    return Buffer.from('pong')
  })

  const rpc = new RPC(new PassThrough(), router)

  const req = rpc.request(42)
  req.send()

  t.alike(await req.reply(), Buffer.from('pong'))
})

test('command router delivers an event to its responder without replying', async (t) => {
  t.plan(3)

  const stream = new PassThrough()
  const router = new RPC.CommandRouter()

  router.respond(42, { requestEncoding: c.uint }, (req, data) => {
    t.is(data, 7)

    return Buffer.from('ignored')
  })

  router.respond(43, () => Buffer.from('pong'))

  const rpc = new RPC(stream, router)

  rpc.event(42).send(c.encode(c.uint, 7))

  const req = rpc.request(43)
  req.send()

  t.alike(await req.reply(), Buffer.from('pong'))
  t.absent(stream.destroyed)
})

test('command router routes from a function of its own', async (t) => {
  let router = new RPC.CommandRouter()

  router.respond(42, () => Buffer.from('one'))

  const rpc = new RPC(new PassThrough(), (req) => router.route(req))

  const first = rpc.request(42)
  first.send()

  t.alike(await first.reply(), Buffer.from('one'))

  router = new RPC.CommandRouter()

  router.respond(43, () => Buffer.from('two'))

  const second = rpc.request(43)
  second.send()

  t.alike(await second.reply(), Buffer.from('two'))

  const removed = rpc.request(42)
  removed.send()

  await t.exception(removed.reply(), /UNKNOWN_COMMAND|Unknown command/)
})

test('no request handler answers requests with an unknown command error', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream)

  rpc.event(42).send('ping')

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { code: 'UNKNOWN_COMMAND' })

  t.absent(stream.destroyed)
  t.ok(rpc.idle)
})

test('plain request answered with a stream fails and releases the stream', async (t) => {
  t.plan(4)

  const rpc = new RPC(new PassThrough(), (req) => {
    if (req.command !== 42) return req.reply('pong')

    req
      .createResponseStream()
      .on('error', noop)
      .on('close', () => t.pass('response stream released'))
  })

  const req = rpc.request(42)
  req.send()

  await t.exception(req.reply(), { code: 'UNEXPECTED_STREAM' })

  const next = rpc.request(43)
  next.send()

  t.alike(await next.reply(), Buffer.from('pong'))

  await new Promise(setImmediate)

  t.ok(rpc.idle)
})

test('throw in request handler', async (t) => {
  const rpc = new RPC(new PassThrough(), () => {
    throw Object.assign(new Error('Nope'), { code: 'E_NOPE' })
  })

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { code: 'E_NOPE' })
})

test('throw in async request handler', async (t) => {
  const rpc = new RPC(new PassThrough(), async () => {
    throw Object.assign(new Error('Nope'), { code: 'E_NOPE' })
  })

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { code: 'E_NOPE' })
})

test('throw an error with number code', async (t) => {
  const error = new Error('Nope')
  error.code = 30
  const rpc = new RPC(new PassThrough(), () => {
    throw error
  })

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { code: '30' })
})

test('throw an error with string errno', async (t) => {
  const error = new Error('Nope')
  error.errno = '21'
  const rpc = new RPC(new PassThrough(), () => {
    throw error
  })

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { errno: 21 })
})

test('error with null code round-trips to empty string', (t) => {
  const error = new Error('Nope')
  error.code = null

  const message = { type: messageType.RESPONSE, id: 1, stream: 0, error, data: null }

  const encoded = c.encode(m.header, message)
  const decoded = c.decode(m.message, encoded)

  t.is(decoded.error.code, '')
})

test('error with undefined code round-trips to empty string', (t) => {
  const error = new Error('Nope')
  error.code = undefined

  const message = { type: messageType.RESPONSE, id: 1, stream: 0, error, data: null }

  const encoded = c.encode(m.header, message)
  const decoded = c.decode(m.message, encoded)

  t.is(decoded.error.code, '')
})

test('request and reply, ipc', async (t) => {
  const ports = IPC.open()

  const a = ports[0].connect()
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  t.teardown(() => b.destroy())

  new RPC(a, async (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('ping'))

    req.reply('pong')
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)
  req.send('ping')

  t.alike(await req.reply(), Buffer.from('pong'))
})

test('request stream, ipc', async (t) => {
  t.plan(4)

  const ports = IPC.open()

  const a = ports[0].connect()
  a.id = 'a'
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  b.id = 'b'
  t.teardown(() => b.destroy())

  new RPC(a, (req) => {
    t.is(req.command, 42)

    const stream = req.createRequestStream()
    stream
      .on('data', (data) => t.alike(data, Buffer.from('foo')))
      .on('end', () => {
        t.pass('stream ended')

        req.reply('bar')
      })
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)

  const stream = req.createRequestStream()
  stream.end('foo')

  t.alike(await req.reply(), Buffer.from('bar'))
})

test('response stream, ipc', async (t) => {
  t.plan(4)

  const ports = IPC.open()

  const a = ports[0].connect()
  a.id = 'a'
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  b.id = 'b'
  t.teardown(() => b.destroy())

  new RPC(a, async (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('foo'))

    const reply = req.createResponseStream()
    reply.end('bar')
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()
  reply
    .on('data', (data) => t.alike(data, Buffer.from('bar')))
    .on('end', () => t.pass('stream ended'))
})

test('large request and reply, ipc', async (t) => {
  const ports = IPC.open()

  const a = ports[0].connect()
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  t.teardown(() => b.destroy())

  new RPC(a, async (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.alloc(4 * 1024 * 1024, 'ping'))

    req.reply(Buffer.alloc(4 * 1024 * 1024, 'pong'))
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)
  req.send(Buffer.alloc(4 * 1024 * 1024, 'ping'))

  t.alike(await req.reply(), Buffer.alloc(4 * 1024 * 1024, 'pong'))
})

test('large request and reply stream, ipc', async (t) => {
  t.plan(3)

  const ports = IPC.open()

  const a = ports[0].connect()
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  t.teardown(() => b.destroy())

  new RPC(a, async (req) => {
    t.is(req.command, 42)

    req.createRequestStream().pipe(req.createResponseStream())
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)

  const stream = req.createRequestStream()

  stream.end(Buffer.alloc(4 * 1024 * 1024, 'ping'))

  const reply = req.createResponseStream()

  reply
    .on('data', (data) => {
      t.alike(data, Buffer.alloc(4 * 1024 * 1024, 'ping'))
    })
    .on('end', () => t.pass('stream ended'))
})

test('request and reply stream backpressure, ipc', async (t) => {
  t.plan(3)

  const ports = IPC.open()

  const a = ports[0].connect()
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  t.teardown(() => b.destroy())

  new RPC(a, async (req) => {
    t.is(req.command, 42)

    const stream = req.createRequestStream()

    setTimeout(() => {
      stream.pipe(req.createResponseStream())
    }, 100)
  })

  const rpc = new RPC(b, () => {})

  const req = rpc.request(42)

  const stream = req.createRequestStream()

  const sent = []
  const received = []

  let backpressured

  for (let i = 0; i < 10000; i++) {
    const data = Buffer.from(`${i}`)
    sent.push(data)
    backpressured = stream.write(data) === false
  }

  stream.end()

  t.ok(backpressured)

  const reply = req.createResponseStream()

  reply.on('data', (data) => received.push(data)).on('end', () => t.alike(sent, received))
})

test('slow reader within maxBufferedBytes, ipc', async (t) => {
  const ports = IPC.open()

  const a = ports[0].connect()
  t.teardown(() => a.destroy())

  const b = ports[1].connect()
  t.teardown(() => b.destroy())

  const chunk = Buffer.alloc(1024, 'a')
  const count = 2048

  new RPC(a, (req) => {
    const stream = req.createResponseStream()
    for (let i = 0; i < count; i++) stream.write(chunk)
    stream.end()
  })

  const rpc = new RPC(b, () => {}, { maxBufferedBytes: 256 * 1024 })

  const req = rpc.request(42)
  req.send()

  const reply = req.createResponseStream()

  let received = 0

  await new Promise((resolve, reject) => {
    reply.on('error', reject).on('end', resolve)

    const read = () => {
      let data
      while ((data = reply.read()) !== null) received += data.byteLength
      if (!reply.destroyed) setTimeout(read, 20)
    }

    setTimeout(read, 20)
  })

  t.is(received, count * chunk.byteLength)
  t.absent(b.destroyed)
})

test('event', async (t) => {
  t.plan(2)

  const rpc = new RPC(new PassThrough(), (req) => {
    t.is(req.command, 42)
    t.alike(req.data, Buffer.from('ping'))
  })

  const req = rpc.event(42)
  req.send('ping')
})

test('many frames in one chunk', (t) => {
  t.plan(1)

  const count = 100000

  const stream = new PassThrough()

  let received = 0

  new RPC(stream, () => {
    if (++received === count) t.pass('every frame received')
  })

  const data = Buffer.from('ping')
  const message = { type: messageType.REQUEST, id: 0, command: 42, stream: 0, data }
  const frame = Buffer.concat([c.encode(m.header, message), data])

  stream.write(Buffer.concat(new Array(count).fill(frame)))
})

test('throw in event request handler', async (t) => {
  t.plan(1)

  const error = new Error('Nope')

  const rpc = new RPC(
    new PassThrough().on('error', (err) => t.is(err, error)),
    () => {
      throw error
    }
  )

  const req = rpc.event(42)
  req.send('ping')
})

test('idle after reply', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => req.reply('pong'))

  const req = rpc.request(42)
  req.send('ping')

  await req.reply()

  t.ok(rpc.idle)
})

test('idle after request stream', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    const stream = req.createRequestStream()
    stream.on('end', () => req.reply('bar')).resume()
  })

  const req = rpc.request(42)

  const stream = req.createRequestStream()
  stream.end('foo')

  await req.reply()

  if (!stream.destroyed) await new Promise((resolve) => stream.on('close', resolve))

  t.ok(rpc.idle)
})

test('idle after request stream destroy', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    const stream = req.createRequestStream()
    stream.on('close', () => req.reply('foo'))
  })

  const req = rpc.request(42)

  const stream = req.createRequestStream()
  setImmediate(() => stream.destroy())

  await req.reply()

  if (!stream.destroyed) await new Promise((resolve) => stream.on('close', resolve))

  t.ok(rpc.idle)
})

test('idle after response stream', async (t) => {
  const rpc = new RPC(new PassThrough(), (req) => {
    req.createResponseStream().end('bar')
  })

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()

  await new Promise((resolve) => reply.on('data', noop).on('close', resolve))

  t.ok(rpc.idle)
})

test('rejects pending requests when the underlying stream errors', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)
  req.send('ping')

  const error = new Error('boom')

  const reply = req.reply().catch((err) => err)

  stream.destroy(error)

  t.is(await reply, error)

  t.ok(rpc.idle)
})

test('destroys in-flight request streams when the underlying stream errors', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)

  const requestStream = req.createRequestStream()
  const error = new Error('boom')

  requestStream.on('close', () => {
    t.absent(requestStream.errored)
    t.ok(rpc.idle)
  })

  stream.destroy(error)
})

test('destroys in-flight response streams when the underlying stream errors', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, (req) => req.createResponseStream())

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()
  const error = new Error('boom')

  reply.on('error', (err) => t.is(err, error)).on('close', () => t.ok(rpc.idle))

  stream.destroy(error)
})

test('rejects pending requests when the underlying stream closes', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)
  req.send('ping')

  const exception = t.exception(req.reply(), { code: 'CHANNEL_CLOSED' })

  stream.destroy()

  await exception

  t.ok(rpc.idle)
})

test('destroys in-flight request streams when the underlying stream closes', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)

  const requestStream = req.createRequestStream()
  requestStream.on('close', () => {
    t.absent(requestStream.errored)
    t.ok(rpc.idle)
  })

  stream.destroy()
})

test('destroys in-flight response streams when the underlying stream closes', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, (req) => req.createResponseStream())

  const req = rpc.request(42)
  req.send('foo')

  const reply = req.createResponseStream()
  reply.on('error', (err) => t.is(err.code, 'CHANNEL_CLOSED')).on('close', () => t.ok(rpc.idle))

  stream.destroy()
})

test('rejects pending requests when the underlying stream ends', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)
  req.send('ping')

  const exception = t.exception(req.reply(), { code: 'CHANNEL_CLOSED' })

  stream.end()

  await exception

  t.ok(rpc.idle)
})

test('rejects requests sent after the underlying stream closes', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  stream.destroy()

  await new Promise((resolve) => stream.once('close', resolve))

  const req = rpc.request(42)
  req.send('ping')

  await t.exception(req.reply(), { code: 'CHANNEL_CLOSED' })

  t.ok(rpc.idle)
})

test('rejects requests whose reply is awaited after the underlying stream closes', async (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  const req = rpc.request(42)
  req.send('ping')

  stream.destroy()

  await new Promise((resolve) => stream.once('close', resolve))

  await t.exception(req.reply(), { code: 'CHANNEL_CLOSED' })

  t.ok(rpc.idle)
})

test('destroys request streams created after the underlying stream closes', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  stream.destroy()

  await new Promise((resolve) => stream.once('close', resolve))

  const req = rpc.request(42)

  const requestStream = req.createRequestStream()
  requestStream.on('close', () => {
    t.absent(requestStream.errored)
    t.ok(rpc.idle)
  })
})

test('destroys response streams created after the underlying stream closes', async (t) => {
  t.plan(2)

  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})

  stream.destroy()

  await new Promise((resolve) => stream.once('close', resolve))

  const req = rpc.request(42)

  const responseStream = req.createResponseStream()
  responseStream
    .on('error', (err) => t.is(err.code, 'CHANNEL_CLOSED'))
    .on('close', () => t.ok(rpc.idle))
})

test('stream frame with error and data flags carries no payload', (t) => {
  const stream = new PassThrough()
  const rpc = new RPC(stream, () => {})
  const collected = []
  const write = stream.write.bind(stream)
  stream.write = (chunk) => {
    collected.push(chunk)
    return write(chunk)
  }

  rpc._sendMessage({
    type: messageType.STREAM, // 3
    id: 2,
    stream: 0x192, // REQUEST | ERROR | DATA
    error: { code: 'E', message: 'gone', errno: 1 },
    data: Buffer.from([0x01])
  })

  t.is(Buffer.concat(collected).toString('hex'), '0d0000000302fd920104676f6e65014502')
})

test('cancel frame encodes to fixed bytes', (t) => {
  const hex =
    '17000000' +
    '04' +
    '01' +
    '09' +
    Buffer.from('Cancelled').toString('hex') +
    '09' +
    Buffer.from('CANCELLED').toString('hex') +
    '01'

  const encoded = c.encode(m.header, {
    type: messageType.CANCEL,
    id: 1,
    error: { message: 'Cancelled', code: 'CANCELLED', errno: -1 }
  })

  t.is(Buffer.from(encoded).toString('hex'), hex)

  const bytes = Buffer.from(hex, 'hex')
  const message = m.message.decode(c.state(0, bytes.length, bytes))

  t.is(message.type, messageType.CANCEL)
  t.is(message.id, 1)
  t.is(message.error.message, 'Cancelled')
  t.is(message.error.code, 'CANCELLED')
  t.is(message.error.errno, -1)
})

test('cancel aborts the handler and rejects the reply', async (t) => {
  t.plan(3)

  const rpc = new RPC(new PassThrough(), (req) => {
    req.signal.addEventListener('abort', () => {
      t.is(req.signal.reason.code, 'CANCELLED')

      req.reply('late')

      t.ok(rpc.idle)
    })
  })

  const req = rpc.request(42)
  req.send('ping')
  req.cancel()

  await t.exception(req.reply(), { code: 'CANCELLED' })
})

test('timeout cancels the request', async (t) => {
  t.plan(2)

  const rpc = new RPC(new PassThrough(), (req) => {
    req.signal.addEventListener('abort', () => t.is(req.signal.reason.code, 'TIMEOUT'))
  })

  const req = rpc.request(42, { timeout: 10 })
  req.send('ping')

  await t.exception(req.reply(), { code: 'TIMEOUT' })
})

test('aborting the signal cancels the request with its reason', async (t) => {
  t.plan(3)

  const reason = new Error('Gave up')
  reason.code = 'GAVE_UP'

  const rpc = new RPC(new PassThrough(), (req) => {
    req.signal.addEventListener('abort', () => {
      t.is(req.signal.reason.message, 'Gave up')
      t.is(req.signal.reason.code, 'GAVE_UP')
    })

    controller.abort(reason)
  })

  const controller = new AbortController()

  const req = rpc.request(42, { signal: controller.signal })
  req.send('ping')

  t.is(await req.reply().catch((err) => err), reason)
})

test('cancel destroys the streams of both ends', (t) => {
  t.plan(5)

  const rpc = new RPC(new PassThrough(), (req) => {
    req
      .createRequestStream()
      .on('error', (err) => t.is(err.code, 'CANCELLED'))
      .on('data', () => outgoing.cancel())
      .on('close', onclose)

    const responseStream = req
      .createResponseStream()
      .on('close', () => t.absent(responseStream.errored))
      .on('close', onclose)
  })

  const outgoing = rpc.request(42)

  const requestStream = outgoing
    .createRequestStream()
    .on('close', () => t.absent(requestStream.errored))
    .on('close', onclose)

  requestStream.write('foo')

  outgoing
    .createResponseStream()
    .on('error', (err) => t.is(err.code, 'CANCELLED'))
    .on('close', onclose)

  let closed = 0

  function onclose() {
    if (++closed === 4) t.ok(rpc.idle)
  }
})

test('cancel before send releases a response stream the peer was told of', async (t) => {
  const rpc = new RPC(new PassThrough())

  const req = rpc.request(42)
  const stream = req.createResponseStream().on('error', noop)

  await new Promise(setImmediate)

  req.cancel()
  req.send()

  await new Promise((resolve) => stream.on('close', resolve))
  await new Promise(setImmediate)

  t.ok(rpc.idle)
})

test('destroying the response stream before the answer cancels the request', (t) => {
  t.plan(2)

  const rpc = new RPC(new PassThrough(), (req) => {
    req.signal.addEventListener('abort', () => {
      t.is(req.signal.reason.code, 'CANCELLED')
      t.ok(rpc.idle)
    })

    stream.destroy()
  })

  const req = rpc.request(42)
  const stream = req.createResponseStream().on('error', noop)
  req.send('ping')
})

test('teardown aborts the handler', (t) => {
  t.plan(1)

  const stream = new PassThrough()

  const rpc = new RPC(stream, (req) => {
    req.signal.addEventListener('abort', () => t.is(req.signal.reason.code, 'CHANNEL_CLOSED'))

    stream.destroy()
  })

  rpc.request(42).send('ping')
})

test('teardown aborts a running event handler', (t) => {
  t.plan(1)

  const stream = new PassThrough()

  const rpc = new RPC(stream, (event) => {
    event.signal.addEventListener('abort', () => t.is(event.signal.reason.code, 'CHANNEL_CLOSED'))

    stream.destroy()
  })

  rpc.event(42).send('ping')
})

test('teardown aborts a handler that has replied but still runs', (t) => {
  t.plan(1)

  const stream = new PassThrough()

  const rpc = new RPC(stream, async (req) => {
    req.reply('pong')

    req.signal.addEventListener('abort', () => t.is(req.signal.reason.code, 'CHANNEL_CLOSED'))

    stream.destroy()

    await new Promise(() => {})
  })

  rpc.request(42).send('ping')
})

function noop() {}
