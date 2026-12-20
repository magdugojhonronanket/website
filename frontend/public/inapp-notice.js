if (/FBAN|FBAV|FB_IAB|Messenger|Instagram/i.test(navigator.userAgent)) {
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('div');
    b.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:99999;background:#fef3c7;color:#78350f;padding:10px 14px;font:14px sans-serif;text-align:center';
    b.textContent = 'For the best experience, tap the ⋯ menu and choose "Open in browser" (Chrome).';
    document.body.appendChild(b);
  });
}