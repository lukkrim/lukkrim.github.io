// Which version of the site a visitor sees: the atrium (default, at /) or
// the lofi room (at /room/). Both pages load this in <head> and set
// <html data-site="atrium|room">.
//
// - Any link with data-site-to="atrium|room" remembers that choice.
// - On the atrium, a visitor who picked the room goes straight to it,
//   unless the link points at something specific (a #hash) or they came here
//   with the browser's Back button (that would bounce them right back).
(function () {
  var KEY = 'samson-site:version';
  var site = document.documentElement.getAttribute('data-site');

  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  var nav = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  var cameBack = !!nav && nav.type === 'back_forward';

  if (site === 'atrium' && read() === 'room' && !location.hash && !cameBack) {
    // shared/theme.js → site root
    var root = document.currentScript.src.replace(/shared\/theme\.js(\?.*)?$/, '');
    location.replace(root + 'room/');
    return;
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('[data-site-to]');
    if (link) save(link.getAttribute('data-site-to'));
  });
})();
