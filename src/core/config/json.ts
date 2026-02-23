// Ensure objects containing BigInt values can be serialized by Express JSON responses.
if (typeof BigInt !== 'undefined' && !(BigInt.prototype as any).toJSON) {
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    value: function bigIntToJSON(this: bigint) {
      return this.toString();
    },
    configurable: true,
    enumerable: false,
    writable: true,
  });
}
