const { Writable } = require('bare-stream')
const { type: t, stream: s } = require('./constants')
const { toError } = require('./messages')

module.exports = class RPCOutgoingStream extends Writable {
  constructor(rpc, request, type, opts) {
    super({ ...opts, eagerOpen: true })

    this._rpc = rpc
    this._request = request
    this._type = type
    this._mask = type === t.REQUEST ? s.REQUEST : s.RESPONSE

    this._pendingOpen = null
    this._flushed = false
    this._acknowledged = false
    this._ended = false
    this._error = null
  }

  _sendOpen() {
    const onflushed = () => {
      this._flushed = true
      this._finishOpen()
    }

    switch (this._type) {
      case t.REQUEST:
        this._rpc._sendMessage(
          {
            type: t.REQUEST,
            id: this._request.id,
            command: this._request.command,
            stream: s.OPEN,
            data: null
          },
          onflushed
        )
        break

      case t.RESPONSE:
        this._rpc._sendMessage(
          {
            type: t.RESPONSE,
            id: this._request.id,
            error: false,
            stream: s.OPEN,
            data: null
          },
          onflushed
        )
        break
    }
  }

  _open(cb) {
    this._pendingOpen = cb
    this._finishOpen()
  }

  _continueOpen() {
    this._acknowledged = true
    this._finishOpen()
  }

  _finishOpen() {
    if (!this._flushed || !this._acknowledged || this._pendingOpen === null) return

    const cb = this._pendingOpen
    this._pendingOpen = null
    cb(null)
  }

  // The reply or the signal of the request already reports why it ended, so the
  // peer is told of the error but the stream is destroyed without it.
  _abort(err) {
    this._error = err
    this.destroy()
  }

  _predestroy() {
    this._continueOpen()
  }

  _write(data, encoding, cb) {
    this._rpc._sendMessage(
      {
        type: t.STREAM,
        id: this._request.id,
        stream: this._mask | s.DATA,
        error: null,
        data
      },
      cb
    )
  }

  _final(cb) {
    this._ended = true

    this._rpc._sendMessage(
      {
        type: t.STREAM,
        id: this._request.id,
        stream: this._mask | s.END,
        error: null,
        data: null
      },
      cb
    )
  }

  _destroy(err, cb) {
    err = err || this._error

    if (this._ended || this._request._reason !== null) {
      cb(null)
    } else if (err) {
      this._rpc._sendMessage(
        {
          type: t.STREAM,
          id: this._request.id,
          stream: this._mask | s.CLOSE | s.ERROR,
          error: toError(err),
          data: null
        },
        cb
      )
    } else {
      this._rpc._sendMessage(
        {
          type: t.STREAM,
          id: this._request.id,
          stream: this._mask | s.CLOSE,
          error: null,
          data: null
        },
        cb
      )
    }
  }
}
