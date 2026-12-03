// Thrown by the proxy pipeline to reject a request.
// `reason` is logged internally; the client only sees the generic `publicMessage`.
class GatewayError extends Error {
  constructor(status, reason, publicMessage, extra = {}) {
    super(reason);
    this.status = status;
    this.reason = reason;
    this.publicMessage = publicMessage;
    this.extra = extra;           // e.g. { headers: { 'Retry-After': 30 } }
  }
}
module.exports = GatewayError;
