EPIC OPTIX — WEB / WEBSITE
==========================

CZ — Jak web nahrát
-------------------
1. Rozbal zip.
2. Nahraj CELÝ obsah složky (všech 5 .html stránek, style.css a složku js/) do kořene
   webhostingu (obvykle public_html/ nebo www/). Strukturu složek neměň.
3. Hotovo. Není potřeba nic instalovat ani sestavovat (žádný build, žádný Node).

Funguje na jakémkoli hostingu statických stránek: klasický webhosting přes FTP,
Cloudflare Pages, Netlify, GitHub Pages, Vercel…

Pozor:
- Web je potřeba otevřít přes hosting nebo lokální server, ne dvojklikem na
  index.html. Prohlížeč z bezpečnostních důvodů nepustí JavaScript moduly
  ze souboru (file://) a 3D objektiv by se nenačetl.
  Rychlý lokální náhled: ve složce spusť  python3 -m http.server 8000
  a otevři http://localhost:8000
- Kontaktní formulář zatím nikam neodesílá (jen ukáže hlášku). Napojit se dá
  např. na Formspree / Netlify Forms — upravuje se v js/main.js (hledej
  "Contact form").
- Písma (Geist) se načítají z Google Fonts a náhled videa z YouTube, takže
  web potřebuje připojení k internetu. Vše ostatní je přibalené.

EN — How to upload
------------------
1. Unzip.
2. Upload EVERYTHING in the folder (all 5 .html pages, style.css and the js/ folder)
   to the web root of the hosting (usually public_html/ or www/). Keep the
   folder structure as is.
3. Done. Nothing to install or build.

Works on any static hosting (FTP hosting, Cloudflare Pages, Netlify,
GitHub Pages, Vercel…).

Notes:
- Open it through a web server, not by double-clicking index.html: browsers
  block JavaScript modules from file:// and the 3D lens would not load.
  Local preview: run  python3 -m http.server 8000  in the folder and open
  http://localhost:8000
- The contact form is not wired to a service yet (it only shows a message).
  Hook it up to e.g. Formspree / Netlify Forms in js/main.js ("Contact form").
- Fonts (Geist) load from Google Fonts and the video thumbnail from YouTube;
  everything else is bundled.

Files
-----
index.html                 home page
optics.html                optics (CQB50°, CQB40, video)
development.html           in development
engineering.html           about / engineering
contact.html               contact + form
style.css                  styles
js/main.js                 scroll animation, menu, form
js/lens.js                 the 3D lens + point-cloud effect
js/vendor/three/           three.js r170 (MIT license, see LICENSE there)
