// A double (or triple) click only selects words when it lands on the words
// themselves. On empty space the browser would otherwise grab the nearest
// word of whatever block is underneath. Dragging to select still works
// from anywhere. Loaded by both versions of the site.
(function () {
  function overText(x, y) {
    var node, off;
    if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(x, y);
      if (pos) { node = pos.offsetNode; off = pos.offset; }
    } else if (document.caretRangeFromPoint) {
      var r = document.caretRangeFromPoint(x, y);
      if (r) { node = r.startContainer; off = r.startOffset; }
    } else {
      return true; // can't tell: leave the browser alone
    }
    if (!node || node.nodeType !== 3) return false;
    var range = document.createRange();
    var offsets = [off, off - 1];
    for (var i = 0; i < offsets.length; i++) {
      var o = offsets[i];
      if (o < 0 || o >= node.length) continue;
      range.setStart(node, o);
      range.setEnd(node, o + 1);
      var rects = range.getClientRects();
      for (var j = 0; j < rects.length; j++) {
        var b = rects[j];
        if (x >= b.left - 1 && x <= b.right + 1 && y >= b.top && y <= b.bottom) return true;
      }
    }
    return false;
  }

  document.addEventListener('mousedown', function (e) {
    if (e.detail < 2 || e.button !== 0) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (!overText(e.clientX, e.clientY)) e.preventDefault();
  });
})();
