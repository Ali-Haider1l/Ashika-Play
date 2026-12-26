(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AshikaArtwork = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  function pad2(n) {
    var s = String(Math.floor(Math.abs(n)));
    return s.length < 2 ? "0" + s : s;
  }

  function xmlEscape(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function episodePosterUri(number, seriesLabel) {
    var num = parseInt(number, 10) || 1;
    var label = xmlEscape(seriesLabel || "SALAHUDDIN AYYUBI");
    var hueShift = (num * 7) % 24;
    var accentA = hueShift > 12 ? "#d81f56" : "#e82c64";
    var accentB = "#8c0f36";
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90" viewBox="0 0 160 90">' +
      '<defs>' +
      '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#1a1d26"/>' +
      '<stop offset="100%" stop-color="#090a0d"/>' +
      '</linearGradient>' +
      '<linearGradient id="a" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="' + accentA + '"/>' +
      '<stop offset="100%" stop-color="' + accentB + '"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<rect width="160" height="90" fill="url(#g)"/>' +
      '<rect x="0" y="0" width="160" height="3" fill="url(#a)"/>' +
      '<circle cx="136" cy="24" r="30" fill="#d81f56" fill-opacity="0.14"/>' +
      '<path d="M0 72 Q40 52 80 68 T160 60 L160 90 L0 90 Z" fill="#050608" fill-opacity="0.72"/>' +
      '<text x="12" y="25" fill="#ff8fb1" font-family="Arial,sans-serif" font-size="9" font-weight="bold" letter-spacing="1.4">' + label.slice(0, 18) + '</text>' +
      '<text x="12" y="64" fill="#f5f6f8" font-family="Arial,sans-serif" font-size="30" font-weight="bold">EP ' + pad2(num) + '</text>' +
      '<rect x="12" y="72" width="38" height="3" rx="1.5" fill="url(#a)"/>' +
      '</svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  return {
    episodePosterUri: episodePosterUri
  };
});
