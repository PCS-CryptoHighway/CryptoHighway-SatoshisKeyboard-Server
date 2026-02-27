"use strict";
// Ensure objects containing BigInt values can be serialized by Express JSON responses.
if (typeof BigInt !== 'undefined' && !BigInt.prototype.toJSON) {
    Object.defineProperty(BigInt.prototype, 'toJSON', {
        value: function bigIntToJSON() {
            return this.toString();
        },
        configurable: true,
        enumerable: false,
        writable: true,
    });
}
//# sourceMappingURL=json.js.map