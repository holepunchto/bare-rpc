const AbortController = require('bare-abort-controller')

module.exports = class RPCIncoming {
  constructor(rpc) {
    this.rpc = rpc

    this._reason = null
    this._controller = null
  }

  get signal() {
    if (this._controller === null) {
      this._controller = new AbortController()

      if (this._reason !== null) this._controller.abort(this._reason)
    }

    return this._controller.signal
  }

  _abort(reason) {
    if (this._reason !== null) return

    this._reason = reason

    if (this._controller !== null) this._controller.abort(reason)
  }
}
