# BlockBull — Privacy Policy / Política de privacidad

Last updated / Última actualización: 9 December 2026 / 9 de diciembre de 2026

---

## English

BlockBull is a browser extension that blocks ads, trackers, cookie notices and other annoyances on websites, and lets you hide page elements and write your own filters. On hard sites like Twitch it also removes stream ads and can claim your drops (off by default). It is not affiliated with, endorsed by or sponsored by Twitch.

**What we collect: nothing.** BlockBull does not collect, sell or share any personal data. It has no accounts, no analytics, no tracking and no servers of its own.

**What stays on your device.** Your settings (blocking on websites on/off, which filter lists are on, your own filters including the elements you hid, the sites where you switched blocking off, your per-site settings, Twitch ad blocking on/off, drop claiming on/off, check interval) and two counters (ads skipped, drops claimed) are saved with the browser's extension storage (`chrome.storage.local`) on your computer. They never leave your device, unless you switch on “Sync my settings” (see “Sync”). Uninstalling the extension deletes them.

**Ad blocking on websites.** BlockBull blocks ads and trackers with filter lists that are included inside the extension: EasyList, EasyList Spanish, uBlock filters, EasyPrivacy, Peter Lowe's list, the Malicious URL Blocklist (URLhaus), the AdGuard URL Tracking filter, and, if you switch them on, the Easylist Cookie List, Fanboy's Annoyance List and regional lists (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). When the extension is installed, the regional list for your browser's language is switched on; the language is read inside the browser and not sent anywhere. Your browser applies them by itself (declarativeNetRequest), so BlockBull does not see or record the pages you visit or what gets blocked (except the tab log described under “Permissions”, which only exists in copies loaded in developer mode and stays in memory on your device). To hide empty ad boxes, a small script on each page reads the names (class and id) of the page's elements and asks the extension which ones to hide. This happens inside your browser; nothing is stored or sent. The bundled lists only change when the extension is updated. BlockBull downloads a list only if you add one yourself by its address (see “Network requests”); from such a list it uses the blocking and hiding filters, never page scripts. When you press "Hide an element", a picker is added to that page only; the site name and the element you chose are saved in your own filters, on your device. Some sites hide content or break when they detect an ad blocker, and some, like YouTube, put their ads inside the page's own data. For those sites only, the uBlock filter lists include small page scripts; they are packaged inside the extension, run only on the sites the lists name, and only switch off ad code or remove the ads from that data inside your browser; they store and send nothing. Addresses on the malware list show a warning page that is part of the extension, with buttons to go back or to enter anyway; nothing is sent anywhere. The clean-links list removes tracking tags such as utm_source or fbclid from addresses inside your browser. When you open the panel's “Settings for this site”, it reads which other sites the current page loaded files from, to list them; that list is not stored unless you choose to block or allow one of them. “Export backup” saves your settings to a file on your computer, and “Import backup” reads a file you choose; neither sends anything. Per-site settings can also switch off JavaScript or element hiding on a site, and “Advanced mode” lets you block or allow kinds of requests and other sites; these are rules your browser applies, kept on your device.

**Network requests.** BlockBull makes only these requests; on other websites it makes none:

- `gql.twitch.tv`: to ask for an ad-free version of the stream you are watching. These requests are anonymous. They send no cookies and no login token.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: Twitch's video servers, to load that ad-free version.
- `www.twitch.tv/drops/inventory`: only if you switch on drop claiming: your drops inventory page, loaded in a hidden frame inside the Twitch tab you are watching (no new tab or window) to press the "Claim" buttons, exactly as you would by hand.
- The address of a filter list you add yourself under “Lists from other sources”, only when you add it or press “Update” (also when you restore a backup or sync from a computer that has such lists). The request carries no cookies and no data about you; like any download, that site sees your IP address.

Nothing is sent to the developer or to any third party.

**Sync (off by default).** If you switch on “Sync my settings”, your settings, your own filters, your sites and the addresses of your added lists (not the counters) are also saved in your browser's own sync storage (`chrome.storage.sync`), so the browser can copy them to your other computers signed in to the same browser account (in Brave, Brave Sync). Together with them, a random code for each computer is saved in sync storage; it is used only so that a computer does not re-apply its own changes, and it identifies nothing else. This goes through your browser's sync service, under its own privacy terms; BlockBull and its developer never receive it. Switching sync off stops it.

**Your Twitch account.** BlockBull never reads, stores or sends your password, cookies or login token. Drops are claimed by pressing the buttons on Twitch's own page, inside your normal browser session.

**Permissions.**

- `storage`: saves your settings and counters on your device and, only if you switch on sync, your settings in the browser's sync storage.
- `alarms`: if you switch on drop claiming (it is off by default), checks every few minutes for drops to claim.
- Access to `https://www.twitch.tv/*` and `https://player.twitch.tv/*` (the Twitch player inside other sites): needed to remove ads from the Twitch player, to claim drops, to press "Start watching" on content warnings if you leave that on, and to keep the stream at full quality when its tab is in the background. The panel keeps the last 20 notes about Twitch ad breaks and the progress of your drops (read from the answer Twitch already sends to your inventory page) in `chrome.storage.local`, on your device.
- `declarativeNetRequestFeedback` (only in copies loaded by hand in developer mode; the Chrome Web Store version does not ask for this permission): shows "This tab's log" in the panel: which addresses the rules blocked, let through or cleaned on that tab. The log is kept in memory for that tab only (`chrome.storage.session`), is never sent anywhere and is deleted when you close the tab or the browser, or press "Clear".
- `declarativeNetRequest`: lets the browser block ad and tracker requests, clean tracking tags from addresses and show the malware warning, using the bundled filter lists and your own settings.
- `contextMenus`: adds “Hide this element…” and “Remove this element” to the right-click menu.
- `scripting`: inserts the CSS that hides empty ad boxes; when you press "Hide an element", adds the element picker to that page; runs the packaged page scripts of the uBlock lists on the sites they name, and the pop-up blocker on the sites where you switched it on.
- `activeTab`: when you open the panel, counts the requests blocked on the current page. The count is shown and not stored.
- Access to all websites (`http://*/*`, `https://*/*`): needed to hide ad boxes and apply your per-site settings on any site you visit. The extension reads nothing else from the pages.

**Children.** BlockBull is not directed at children and collects no data from anyone.

**Changes.** If this policy changes, the new version will be published at this same address with a new date.

**Contact:** use the developer email shown on BlockBull's page in the Chrome Web Store.

---

## Español

BlockBull es una extensión del navegador que bloquea anuncios, rastreadores, avisos de cookies y otras molestias en las webs, y te deja ocultar elementos de una página y escribir tus propios filtros. En webs difíciles como Twitch también quita los anuncios de los directos y puede reclamar tus drops (viene apagado). No tiene relación con Twitch, ni está respaldada ni patrocinada por Twitch.

**Qué datos recogemos: ninguno.** BlockBull no recoge, vende ni comparte ningún dato personal. No tiene cuentas, ni analíticas, ni rastreo, ni servidores propios.

**Lo que se queda en tu dispositivo.** Tus ajustes (bloquear en todas las webs sí/no, qué listas de filtros están activas, tus propios filtros incluidos los elementos que ocultaste, las webs donde lo apagaste, tus ajustes por web, quitar anuncios de Twitch sí/no, reclamar drops sí/no, cada cuántos minutos) y dos contadores (anuncios evitados, drops reclamados) se guardan en el almacenamiento de extensiones del navegador (`chrome.storage.local`), en tu ordenador. Nunca salen de tu dispositivo, salvo que actives «Sincronizar mis ajustes» (ver «Sincronización»). Al desinstalar la extensión se borran.

**Bloqueo de anuncios en las webs.** BlockBull bloquea anuncios y rastreadores con listas de filtros que van dentro de la extensión: EasyList, EasyList Spanish, los filtros de uBlock, EasyPrivacy, la lista de Peter Lowe, la Malicious URL Blocklist (URLhaus), el AdGuard URL Tracking filter y, si las activas, la Easylist Cookie List, la Fanboy's Annoyance List y las listas regionales (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Al instalar la extensión se activa la lista regional del idioma de tu navegador; el idioma se lee dentro del navegador y no se envía a ningún sitio. Las aplica el propio navegador (declarativeNetRequest), así que BlockBull no ve ni registra las páginas que visitas ni lo que se bloquea (salvo el registro de la pestaña que se explica en «Permisos», que solo existe en las copias cargadas en modo desarrollador y se queda en la memoria de tu dispositivo). Para ocultar los huecos de los anuncios, un pequeño script en cada página lee los nombres (class e id) de los elementos y pregunta a la extensión cuáles ocultar. Todo pasa dentro de tu navegador: no se guarda ni se envía nada. Las listas incluidas solo cambian cuando se actualiza la extensión. BlockBull solo descarga una lista si la añades tú por su dirección (ver «Conexiones»); de esa lista usa los filtros de bloqueo y de ocultar, nunca scripts de página. Cuando pulsas "Ocultar un elemento", el selector se añade solo a esa página; el nombre de la web y el elemento que eliges se guardan en tus propios filtros, en tu dispositivo. Algunas webs ocultan contenido o se rompen cuando detectan un bloqueador, y otras, como YouTube, meten sus anuncios en los propios datos de la página. Solo para esas webs, las listas de uBlock traen pequeños scripts de página; van dentro de la extensión, solo se ejecutan en las webs que nombran las listas y lo único que hacen es desactivar el código de anuncios o quitar los anuncios de esos datos dentro de tu navegador; no guardan ni envían nada. Las direcciones de la lista de malware muestran un aviso que forma parte de la extensión, con botones para volver o entrar igualmente; no se envía nada. La lista de enlaces limpios quita de las direcciones etiquetas de rastreo como utm_source o fbclid dentro de tu navegador. Cuando abres «Ajustes de esta web» en el panel, lee de qué otras webs ha cargado archivos la página actual para mostrarlas; esa lista no se guarda salvo que decidas bloquear o permitir alguna. «Exportar copia» guarda tus ajustes en un archivo de tu ordenador, e «Importar copia» lee el archivo que elijas; ninguna de las dos envía nada. Los ajustes por web también pueden apagar el JavaScript o la ocultación de elementos en una web, y el «Modo avanzado» te deja bloquear o permitir tipos de peticiones y otras webs; son reglas que aplica tu navegador y se guardan en tu dispositivo.

**Conexiones.** BlockBull solo hace estas conexiones; en las demás webs no hace ninguna:

- `gql.twitch.tv`: para pedir una versión sin anuncios del directo que estás viendo. Estas peticiones son anónimas: no envían cookies ni tu token de sesión.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: los servidores de vídeo de Twitch, para cargar esa versión sin anuncios.
- `www.twitch.tv/drops/inventory`: solo si activas reclamar drops: tu inventario de drops, que se carga escondido dentro de la pestaña de Twitch que estás viendo (sin abrir pestañas ni ventanas) para pulsar los botones "Reclamar", igual que harías tú a mano.
- La dirección de una lista de filtros que añadas tú en «Listas de otras fuentes», solo al añadirla o pulsar «Actualizar» (también al restaurar una copia o sincronizar desde un ordenador que tenga esas listas). La petición no lleva cookies ni datos sobre ti; como en cualquier descarga, esa web ve tu dirección IP.

No se envía nada al desarrollador ni a terceros.

**Sincronización (apagada por defecto).** Si activas «Sincronizar mis ajustes», tus ajustes, tus filtros, tus webs y las direcciones de tus listas añadidas (no los contadores) se guardan también en el almacenamiento sincronizado de tu navegador (`chrome.storage.sync`), para que el navegador los copie a tus otros ordenadores con la misma cuenta del navegador (en Brave, Brave Sync). Junto a ellos se guarda un código al azar de cada ordenador, que solo sirve para que un ordenador no vuelva a aplicar sus propios cambios; no identifica nada más. Pasa por el servicio de sincronización de tu navegador, con sus propias condiciones de privacidad; BlockBull y su desarrollador nunca lo reciben. Al apagar la sincronización se deja de hacer.

**Tu cuenta de Twitch.** BlockBull nunca lee, guarda ni envía tu contraseña, tus cookies ni tu token de sesión. Los drops se reclaman pulsando los botones de la propia página de Twitch, dentro de tu sesión normal del navegador.

**Permisos.**

- `storage`: guarda tus ajustes y contadores en tu dispositivo y, solo si activas la sincronización, tus ajustes en el almacenamiento sincronizado del navegador.
- `alarms`: si activas reclamar drops (viene apagado), revisa cada pocos minutos si hay drops para reclamar.
- Acceso a `https://www.twitch.tv/*` y `https://player.twitch.tv/*` (el reproductor de Twitch dentro de otras webs): necesario para quitar los anuncios del reproductor de Twitch, reclamar los drops, pulsar «Empezar a ver» en los avisos de contenido si lo dejas encendido y mantener la calidad cuando la pestaña está en segundo plano. El panel guarda las 20 últimas notas sobre las pausas de anuncios de Twitch y el progreso de tus drops (leído de la respuesta que Twitch ya manda a tu página de inventario) en `chrome.storage.local`, en tu dispositivo.
- `declarativeNetRequestFeedback` (solo en las copias cargadas a mano en modo desarrollador; la versión de la Chrome Web Store no lo pide): muestra «Registro de esta pestaña» en el panel: qué direcciones han bloqueado, dejado pasar o limpiado las reglas en esa pestaña. El registro se guarda en memoria y solo para esa pestaña (`chrome.storage.session`), nunca se envía y se borra al cerrar la pestaña o el navegador, o al pulsar «Vaciar».
- `declarativeNetRequest`: permite al navegador bloquear anuncios y rastreadores, limpiar las etiquetas de rastreo de las direcciones y mostrar el aviso de malware, con las listas incluidas y tus ajustes.
- `contextMenus`: añade «Ocultar este elemento…» y «Quitar este elemento» al menú del clic derecho.
- `scripting`: inserta el CSS que oculta los huecos de los anuncios; cuando pulsas "Ocultar un elemento", añade el selector a esa página; ejecuta los scripts de página incluidos en las listas de uBlock en las webs que nombran, y el bloqueo de ventanas emergentes en las webs donde lo activaste.
- `activeTab`: al abrir el panel, cuenta las peticiones bloqueadas en la página actual. Solo se muestra, no se guarda.
- Acceso a todas las webs (`http://*/*`, `https://*/*`): necesario para ocultar los huecos de anuncios y aplicar tus ajustes por web en cualquier web. La extensión no lee nada más de las páginas.

**Menores.** BlockBull no está dirigida a menores y no recoge datos de nadie.

**Cambios.** Si esta política cambia, la nueva versión se publicará en esta misma dirección con una fecha nueva.

**Contacto:** usa el correo del desarrollador que aparece en la página de BlockBull en la Chrome Web Store.

---

## Français

Dernière mise à jour : 9 décembre 2026

BlockBull est une extension de navigateur qui bloque les publicités, les traqueurs, les bandeaux de cookies et d’autres nuisances sur les sites web, et qui te permet de masquer des éléments de page et d’écrire tes propres filtres. Sur les sites difficiles comme Twitch, il supprime aussi les publicités des streams et peut récupérer tes drops (désactivé par défaut). Il n’est ni affilié à Twitch, ni approuvé ou sponsorisé par Twitch.

**Ce que nous collectons : rien.** BlockBull ne collecte, ne vend ni ne partage aucune donnée personnelle. Il n’a ni comptes, ni outils d’analyse, ni suivi, ni serveurs à lui.

**Ce qui reste sur ton appareil.** Tes réglages (blocage sur les sites web activé/désactivé, listes de filtres activées, tes propres filtres y compris les éléments que tu as masqués, les sites où tu as désactivé le blocage, tes réglages par site, blocage des pubs Twitch activé/désactivé, récupération des drops activée/désactivée, intervalle de vérification) et deux compteurs (pubs évitées, drops récupérés) sont enregistrés dans le stockage d’extensions du navigateur (`chrome.storage.local`) sur ton ordinateur. Ils ne quittent jamais ton appareil, sauf si tu actives « Synchroniser mes réglages » (voir « Synchronisation »). Désinstaller l’extension les supprime.

**Blocage des pubs sur les sites web.** BlockBull bloque les pubs et les traqueurs avec des listes de filtres incluses dans l’extension : EasyList, EasyList Spanish, uBlock filters, EasyPrivacy, Peter Lowe's list, la Malicious URL Blocklist (URLhaus), le AdGuard URL Tracking filter et, si tu les actives, la Easylist Cookie List, la Fanboy's Annoyance List et les listes régionales (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Quand l’extension est installée, la liste régionale correspondant à la langue de ton navigateur est activée ; la langue est lue à l’intérieur du navigateur et n’est envoyée nulle part. Ton navigateur les applique de lui-même (declarativeNetRequest), donc BlockBull ne voit ni n’enregistre les pages que tu visites ni ce qui est bloqué. Pour masquer les cadres publicitaires vides, un petit script présent sur chaque page lit les noms (class et id) des éléments de la page et demande à l’extension lesquels masquer. Cela se passe à l’intérieur de ton navigateur ; rien n’est stocké ni envoyé. Les listes incluses ne changent que lorsque l’extension est mise à jour. BlockBull ne télécharge une liste que si tu en ajoutes une toi-même par son adresse (voir « Requêtes réseau ») ; d’une telle liste, il utilise les filtres de blocage et de masquage, jamais les scripts de page. Quand tu appuies sur « Masquer un élément », un sélecteur est ajouté à cette page uniquement ; le nom du site et l’élément que tu as choisi sont enregistrés dans tes propres filtres, sur ton appareil. Certains sites masquent du contenu ou plantent quand ils détectent un bloqueur de pubs, et d’autres, comme YouTube, mettent leurs pubs dans les données mêmes de la page. Pour ces sites seulement, les listes de filtres uBlock incluent de petits scripts de page ; ils sont intégrés à l’extension, ne s’exécutent que sur les sites que les listes nomment, et se contentent de désactiver le code publicitaire ou de retirer les pubs de ces données dans ton navigateur ; ils n’enregistrent et n’envoient rien. Les adresses de la liste de logiciels malveillants affichent une page d’avertissement qui fait partie de l’extension, avec des boutons pour revenir en arrière ou entrer quand même ; rien n’est envoyé nulle part. La liste de liens propres retire des adresses les balises de suivi comme utm_source ou fbclid, à l’intérieur de ton navigateur. Quand tu ouvres « Réglages pour ce site » dans le panneau, il lit de quels autres sites la page actuelle a chargé des fichiers, afin de les lister ; cette liste n’est pas stockée, sauf si tu choisis d’en bloquer ou d’en autoriser un. « Exporter la sauvegarde » enregistre tes réglages dans un fichier sur ton ordinateur, et « Importer la sauvegarde » lit un fichier que tu choisis ; ni l’un ni l’autre n’envoie quoi que ce soit. Les réglages par site peuvent aussi désactiver JavaScript ou le masquage d’éléments sur un site, et le « Mode avancé » te permet de bloquer ou d’autoriser des types de requêtes et d’autres sites ; ce sont des règles que ton navigateur applique, conservées sur ton appareil.

**Requêtes réseau.** BlockBull n’effectue que ces requêtes ; sur les autres sites web, il n’en fait aucune :

- `gql.twitch.tv` : pour demander une version sans pub du stream que tu regardes. Ces requêtes sont anonymes. Elles n’envoient ni cookies ni jeton de connexion.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net` : les serveurs vidéo de Twitch, pour charger cette version sans pub.
- `www.twitch.tv/drops/inventory` : uniquement si tu actives la récupération des drops : ta page d’inventaire de drops, chargée de façon invisible dans l’onglet Twitch que tu regardes (sans nouvel onglet ni fenêtre) pour appuyer sur les boutons « Claim », exactement comme tu le ferais à la main.
- L’adresse d’une liste de filtres que tu ajoutes toi-même sous « Listes d’autres sources », uniquement quand tu l’ajoutes ou que tu appuies sur « Mettre à jour » (aussi quand tu restaures une sauvegarde ou que tu synchronises depuis un ordinateur qui a de telles listes). La requête ne contient ni cookies ni données sur toi ; comme pour tout téléchargement, ce site voit ton adresse IP.

Rien n’est envoyé au développeur ni à un tiers.

**Synchronisation (désactivée par défaut).** Si tu actives « Synchroniser mes réglages », tes réglages, tes propres filtres, tes sites et les adresses des listes que tu as ajoutées (pas les compteurs) sont aussi enregistrés dans le stockage de synchronisation propre à ton navigateur (`chrome.storage.sync`), afin que le navigateur puisse les copier sur tes autres ordinateurs connectés au même compte de navigateur (dans Brave, Brave Sync). Avec eux, un code aléatoire propre à chaque ordinateur est aussi enregistré ; il sert uniquement à ce qu’un ordinateur ne réapplique pas ses propres modifications, et il n’identifie rien d’autre. Cela passe par le service de synchronisation de ton navigateur, selon ses propres conditions de confidentialité ; BlockBull et son développeur ne les reçoivent jamais. Désactiver la synchronisation l’arrête.

**Ton compte Twitch.** BlockBull ne lit, ne stocke ni n’envoie jamais ton mot de passe, tes cookies ou ton jeton de connexion. Les drops sont récupérés en appuyant sur les boutons de la page même de Twitch, dans ta session de navigation habituelle.

**Autorisations.**

- `storage` : enregistre tes réglages et tes compteurs sur ton appareil et, uniquement si tu actives la synchronisation, tes réglages dans le stockage de synchronisation du navigateur.
- `alarms` : si tu actives la récupération des drops (désactivée par défaut), vérifie toutes les quelques minutes s’il y a des drops à récupérer.
- Accès à `https://www.twitch.tv/*` et `https://player.twitch.tv/*` (le lecteur Twitch dans d'autres sites) : nécessaire pour supprimer les pubs du lecteur Twitch, récupérer les drops, cliquer sur « Commencer à regarder » sur les avertissements de contenu si tu le laisses activé, et garder la qualité quand l'onglet est en arrière-plan. Le panneau garde les 20 dernières notes sur les pauses pub de Twitch et la progression de tes drops (lue dans la réponse que Twitch envoie déjà à ta page d'inventaire) dans `chrome.storage.local`, sur ton appareil.
- `declarativeNetRequestFeedback` (uniquement dans les copies chargées à la main en mode développeur ; la version du Chrome Web Store ne le demande pas) : affiche « Journal de cet onglet » dans le panneau : les adresses que les règles ont bloquées, laissées passer ou nettoyées dans cet onglet. Le journal reste en mémoire pour cet onglet seulement (`chrome.storage.session`), n'est jamais envoyé et s'efface quand tu fermes l'onglet ou le navigateur, ou quand tu appuies sur « Vider ».
- `declarativeNetRequest` : permet au navigateur de bloquer les requêtes de pubs et de traqueurs, de nettoyer les balises de suivi des adresses et d’afficher l’avertissement de logiciel malveillant, à partir des listes de filtres incluses et de tes propres réglages.
- `contextMenus` : ajoute « Masquer cet élément… » et « Supprimer cet élément » au menu du clic droit.
- `scripting` : insère le CSS qui masque les cadres publicitaires vides ; quand tu appuies sur « Masquer un élément », ajoute le sélecteur d’élément à cette page ; exécute les scripts de page intégrés des listes uBlock sur les sites qu’elles nomment, et le bloqueur de pop-ups sur les sites où tu l’as activé.
- `activeTab` : quand tu ouvres le panneau, compte les requêtes bloquées sur la page actuelle. Le total est affiché et non stocké.
- Accès à tous les sites web (`http://*/*`, `https://*/*`) : nécessaire pour masquer les cadres publicitaires et appliquer tes réglages par site sur n’importe quel site que tu visites. L’extension ne lit rien d’autre sur les pages.

**Enfants.** BlockBull ne s’adresse pas aux enfants et ne collecte de données de personne.

**Modifications.** Si cette politique change, la nouvelle version sera publiée à cette même adresse avec une nouvelle date.

**Contact :** utilise l’adresse e-mail du développeur indiquée sur la page de BlockBull dans le Chrome Web Store.

---

## Deutsch

Zuletzt aktualisiert: 9. Dezember 2026

BlockBull ist eine Browser-Erweiterung, die Werbung, Tracker, Cookie-Hinweise und andere Störungen auf Websites blockiert und dir erlaubt, Seitenelemente auszublenden und eigene Filter zu schreiben. Auf schwierigen Websites wie Twitch entfernt sie außerdem Stream-Werbung und kann deine Drops abholen (standardmäßig aus). Sie steht in keiner Verbindung zu Twitch und wird weder von Twitch unterstützt noch gesponsert.

**Was wir sammeln: nichts.** BlockBull sammelt, verkauft oder teilt keinerlei personenbezogene Daten. Es gibt keine Konten, keine Analyse, kein Tracking und keine eigenen Server.

**Was auf deinem Gerät bleibt.** Deine Einstellungen (Blockieren auf Websites an/aus, welche Filterlisten an sind, deine eigenen Filter einschließlich der Elemente, die du ausgeblendet hast, die Websites, auf denen du das Blockieren ausgeschaltet hast, deine Einstellungen pro Website, Twitch-Werbeblockierung an/aus, Drops abholen an/aus, Prüfintervall) und zwei Zähler (übersprungene Werbung, geholte Drops) werden im Erweiterungsspeicher des Browsers (`chrome.storage.local`) auf deinem Computer gespeichert. Sie verlassen dein Gerät nie, es sei denn, du schaltest „Einstellungen synchronisieren“ ein (siehe „Synchronisierung“). Wenn du die Erweiterung deinstallierst, werden sie gelöscht.

**Werbeblockierung auf Websites.** BlockBull blockiert Werbung und Tracker mit Filterlisten, die in der Erweiterung enthalten sind: EasyList, EasyList Spanish, uBlock filters, EasyPrivacy, Peter Lowe's list, die Malicious URL Blocklist (URLhaus), den AdGuard URL Tracking filter und, wenn du sie einschaltest, die Easylist Cookie List, Fanboy's Annoyance List und regionale Listen (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Bei der Installation der Erweiterung wird die regionale Liste für die Sprache deines Browsers eingeschaltet; die Sprache wird im Browser gelesen und nirgendwohin gesendet. Dein Browser wendet die Listen selbst an (declarativeNetRequest), daher sieht oder speichert BlockBull weder die Seiten, die du besuchst, noch was blockiert wird. Um leere Werbeflächen auszublenden, liest ein kleines Skript auf jeder Seite die Namen (class und id) der Elemente der Seite und fragt die Erweiterung, welche ausgeblendet werden sollen. Das geschieht in deinem Browser; nichts wird gespeichert oder gesendet. Die mitgelieferten Listen ändern sich nur, wenn die Erweiterung aktualisiert wird. BlockBull lädt eine Liste nur herunter, wenn du selbst eine über ihre Adresse hinzufügst (siehe „Netzwerkanfragen“); aus einer solchen Liste nutzt es die Blockier- und Ausblendfilter, niemals Seitenskripte. Wenn du auf "Element ausblenden" drückst, wird nur dieser Seite eine Auswahlhilfe hinzugefügt; der Name der Website und das gewählte Element werden in deinen eigenen Filtern auf deinem Gerät gespeichert. Manche Websites verbergen Inhalte oder funktionieren nicht mehr, wenn sie einen Werbeblocker erkennen, und manche, wie YouTube, stecken ihre Werbung in die Daten der Seite selbst. Nur für diese Websites enthalten die uBlock-Filterlisten kleine Seitenskripte; sie sind in der Erweiterung verpackt, laufen nur auf den Websites, die die Listen nennen, und schalten nur Werbecode ab oder entfernen die Werbung aus diesen Daten in deinem Browser; sie speichern und senden nichts. Adressen auf der Malware-Liste zeigen eine Warnseite, die Teil der Erweiterung ist, mit Schaltflächen zum Zurückgehen oder zum trotzdem Öffnen; nichts wird irgendwohin gesendet. Die Liste für saubere Links entfernt Tracking-Zusätze wie utm_source oder fbclid in deinem Browser aus Adressen. Wenn du im Panel „Einstellungen für diese Seite“ öffnest, liest es, von welchen anderen Websites die aktuelle Seite Dateien geladen hat, um sie aufzulisten; diese Liste wird nicht gespeichert, es sei denn, du entscheidest dich, eine davon zu blockieren oder zu erlauben. „Sicherung exportieren“ speichert deine Einstellungen in einer Datei auf deinem Computer, und „Sicherung importieren“ liest eine Datei, die du auswählst; beides sendet nichts. Mit den Einstellungen pro Website kannst du außerdem JavaScript oder das Ausblenden von Elementen auf einer Website ausschalten, und im „Erweiterten Modus“ kannst du Arten von Anfragen und andere Websites blockieren oder erlauben; das sind Regeln, die dein Browser anwendet und die auf deinem Gerät bleiben.

**Netzwerkanfragen.** BlockBull stellt nur diese Anfragen; auf anderen Websites stellt es keine:

- `gql.twitch.tv`: um eine werbefreie Version des Streams anzufordern, den du ansiehst. Diese Anfragen sind anonym. Sie senden keine Cookies und kein Login-Token.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: die Videoserver von Twitch, um diese werbefreie Version zu laden.
- `www.twitch.tv/drops/inventory`: nur wenn du das Abholen von Drops einschaltest: die Seite mit deinem Drops-Inventar, unsichtbar in dem Twitch-Tab geladen, den du gerade ansiehst (ohne neuen Tab oder neues Fenster), um die „Claim“-Schaltflächen zu drücken, genau wie du es von Hand tun würdest.
- Die Adresse einer Filterliste, die du selbst unter „Listen aus anderen Quellen“ hinzufügst, nur wenn du sie hinzufügst oder auf „Aktualisieren“ drückst (auch wenn du eine Sicherung wiederherstellst oder von einem Computer synchronisierst, der solche Listen hat). Die Anfrage enthält keine Cookies und keine Daten über dich; wie bei jedem Download sieht diese Website deine IP-Adresse.

Nichts wird an den Entwickler oder an Dritte gesendet.

**Synchronisierung (standardmäßig aus).** Wenn du „Einstellungen synchronisieren“ einschaltest, werden deine Einstellungen, deine eigenen Filter, deine Websites und die Adressen deiner hinzugefügten Listen (nicht die Zähler) zusätzlich im eigenen Synchronisierungsspeicher deines Browsers (`chrome.storage.sync`) gespeichert, damit der Browser sie auf deine anderen Computer kopieren kann, die mit demselben Browserkonto angemeldet sind (in Brave: Brave Sync). Zusammen damit wird ein Zufallscode für jeden Computer gespeichert; er dient nur dazu, dass ein Computer seine eigenen Änderungen nicht noch einmal anwendet, und identifiziert sonst nichts. Das läuft über den Synchronisierungsdienst deines Browsers, unter dessen eigenen Datenschutzbedingungen; BlockBull und sein Entwickler erhalten es nie. Wenn du die Synchronisierung ausschaltest, hört sie auf.

**Dein Twitch-Konto.** BlockBull liest, speichert oder sendet niemals dein Passwort, deine Cookies oder dein Login-Token. Drops werden abgeholt, indem die Schaltflächen auf der eigenen Seite von Twitch gedrückt werden, in deiner normalen Browser-Sitzung.

**Berechtigungen.**

- `storage`: speichert deine Einstellungen und Zähler auf deinem Gerät und, nur wenn du die Synchronisierung einschaltest, deine Einstellungen im Synchronisierungsspeicher des Browsers.
- `alarms`: wenn du das Abholen von Drops einschaltest (standardmäßig aus), prüft alle paar Minuten, ob Drops abholbereit sind.
- Zugriff auf `https://www.twitch.tv/*` und `https://player.twitch.tv/*` (der Twitch-Player auf anderen Websites): nötig, um Werbung aus dem Twitch-Player zu entfernen, Drops abzuholen, bei Inhaltswarnungen „Ansehen“ zu drücken, wenn du das eingeschaltet lässt, und die Qualität zu halten, wenn der Tab im Hintergrund ist. Das Panel speichert die letzten 20 Notizen zu Twitch-Werbepausen und den Fortschritt deiner Drops (aus der Antwort, die Twitch ohnehin an deine Inventarseite schickt) in `chrome.storage.local` auf deinem Gerät.
- `declarativeNetRequestFeedback` (nur in von Hand im Entwicklermodus geladenen Kopien; die Version aus dem Chrome Web Store fragt diese Berechtigung nicht an): zeigt „Protokoll dieses Tabs“ im Panel: welche Adressen die Regeln in diesem Tab blockiert, durchgelassen oder bereinigt haben. Das Protokoll bleibt nur für diesen Tab im Arbeitsspeicher (`chrome.storage.session`), wird nie gesendet und wird gelöscht, wenn du den Tab oder den Browser schließt oder „Leeren“ drückst.
- `declarativeNetRequest`: lässt den Browser Werbe- und Tracker-Anfragen blockieren, Tracking-Zusätze aus Adressen entfernen und die Malware-Warnung anzeigen, anhand der mitgelieferten Filterlisten und deiner eigenen Einstellungen.
- `contextMenus`: fügt „Dieses Element ausblenden…“ und „Dieses Element entfernen“ zum Rechtsklick-Menü hinzu.
- `scripting`: fügt das CSS ein, das leere Werbeflächen ausblendet; fügt, wenn du auf "Element ausblenden" drückst, die Elementauswahl zu dieser Seite hinzu; führt die verpackten Seitenskripte der uBlock-Listen auf den Websites aus, die sie nennen, und den Pop-up-Blocker auf den Websites, auf denen du ihn eingeschaltet hast.
- `activeTab`: zählt, wenn du das Panel öffnest, die auf der aktuellen Seite blockierten Anfragen. Die Zahl wird angezeigt und nicht gespeichert.
- Zugriff auf alle Websites (`http://*/*`, `https://*/*`): nötig, um Werbeflächen auszublenden und deine Einstellungen pro Website auf jeder besuchten Website anzuwenden. Die Erweiterung liest sonst nichts von den Seiten.

**Kinder.** BlockBull richtet sich nicht an Kinder und sammelt von niemandem Daten.

**Änderungen.** Wenn sich diese Richtlinie ändert, wird die neue Version unter derselben Adresse mit neuem Datum veröffentlicht.

**Kontakt:** Verwende die E-Mail-Adresse des Entwicklers, die auf der Seite von BlockBull im Chrome Web Store angezeigt wird.

---

## Italiano

Ultimo aggiornamento: 9 dicembre 2026

BlockBull è un’estensione del browser che blocca pubblicità, tracker, avvisi sui cookie e altri elementi fastidiosi sui siti web, e ti permette di nascondere elementi delle pagine e di scrivere i tuoi filtri. Sui siti difficili come Twitch rimuove anche la pubblicità dello streaming e può riscattare i tuoi drop (disattivato per impostazione predefinita). Non è affiliata a Twitch, né approvata o sponsorizzata da Twitch.

**Cosa raccogliamo: niente.** BlockBull non raccoglie, non vende né condivide alcun dato personale. Non ha account, né analisi, né tracciamento, né server propri.

**Cosa resta sul tuo dispositivo.** Le tue impostazioni (blocco sui siti web attivo/disattivo, quali liste di filtri sono attive, i tuoi filtri, inclusi gli elementi che hai nascosto, i siti in cui hai disattivato il blocco, le impostazioni per singolo sito, blocco della pubblicità di Twitch attivo/disattivo, riscatto dei drop attivo/disattivo, intervallo di controllo) e due contatori (pubblicità saltate, drop riscattati) vengono salvati nell’archiviazione delle estensioni del browser (`chrome.storage.local`) sul tuo computer. Non lasciano mai il tuo dispositivo, a meno che tu non attivi «Sincronizza le mie impostazioni» (vedi «Sincronizzazione»). Disinstallando l’estensione vengono eliminati.

**Blocco della pubblicità sui siti web.** BlockBull blocca pubblicità e tracker con liste di filtri incluse nell’estensione: EasyList, EasyList Spanish, filtri uBlock, EasyPrivacy, la lista di Peter Lowe, la Malicious URL Blocklist (URLhaus), l’AdGuard URL Tracking filter e, se le attivi, la Easylist Cookie List, la Fanboy’s Annoyance List e le liste regionali (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Quando l’estensione viene installata, si attiva la lista regionale per la lingua del tuo browser; la lingua viene letta all’interno del browser e non viene inviata da nessuna parte. Il tuo browser le applica da solo (declarativeNetRequest), quindi BlockBull non vede né registra le pagine che visiti né ciò che viene bloccato. Per nascondere i riquadri pubblicitari vuoti, un piccolo script su ogni pagina legge i nomi (class e id) degli elementi della pagina e chiede all’estensione quali nascondere. Questo avviene all’interno del browser; non viene salvato né inviato nulla. Le liste incluse cambiano solo quando l’estensione viene aggiornata. BlockBull scarica una lista solo se ne aggiungi una tu stesso con il suo indirizzo (vedi «Richieste di rete»); di una lista di questo tipo usa i filtri di blocco e di nascondimento, mai gli script di pagina. Quando premi "Nascondi un elemento", un selettore viene aggiunto solo a quella pagina; il nome del sito e l’elemento che hai scelto vengono salvati nei tuoi filtri, sul tuo dispositivo. Alcuni siti nascondono contenuti o smettono di funzionare quando rilevano un blocco della pubblicità, e altri, come YouTube, mettono la pubblicità nei dati stessi della pagina. Solo per quei siti, le liste di filtri uBlock includono piccoli script di pagina; sono inclusi nell’estensione, vengono eseguiti solo sui siti indicati dalle liste e si limitano a disattivare il codice pubblicitario o a togliere la pubblicità da quei dati nel tuo browser; non salvano né inviano nulla. Gli indirizzi presenti nella lista dei malware mostrano una pagina di avviso che fa parte dell’estensione, con pulsanti per tornare indietro o per entrare comunque; non viene inviato nulla da nessuna parte. La lista dei link puliti rimuove dagli indirizzi, all’interno del browser, i tag di tracciamento come utm_source o fbclid. Quando apri «Impostazioni per questo sito» nel pannello, questo legge da quali altri siti la pagina attuale ha caricato file, per elencarli; l’elenco non viene salvato a meno che tu non scelga di bloccare o consentire uno di quei siti. «Esporta su file» salva le tue impostazioni in un file sul tuo computer e «Importa da file» legge un file che scegli tu; nessuno dei due invia nulla. Le impostazioni per singolo sito possono anche disattivare JavaScript o il nascondimento degli elementi su un sito, e la «Modalità avanzata» ti permette di bloccare o consentire tipi di richieste e altri siti; sono regole che applica il tuo browser, conservate sul tuo dispositivo.

**Richieste di rete.** BlockBull fa solo queste richieste; sugli altri siti web non ne fa nessuna:

- `gql.twitch.tv`: per chiedere una versione senza pubblicità dello streaming che stai guardando. Queste richieste sono anonime. Non inviano cookie né token di accesso.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: i server video di Twitch, per caricare quella versione senza pubblicità.
- `www.twitch.tv/drops/inventory`: solo se attivi il riscatto dei drop: la pagina del tuo inventario dei drop, caricata in modo invisibile dentro la scheda di Twitch che stai guardando (senza nuove schede o finestre) per premere i pulsanti «Riscatta» ("Claim"), esattamente come faresti a mano.
- L’indirizzo di una lista di filtri che aggiungi tu in «Liste da altre fonti», solo quando la aggiungi o premi «Aggiorna» (anche quando ripristini un backup o sincronizzi da un computer che ha liste di questo tipo). La richiesta non porta cookie né dati su di te; come in qualsiasi download, quel sito vede il tuo indirizzo IP.

Non viene inviato nulla allo sviluppatore né a terze parti.

**Sincronizzazione (disattivata per impostazione predefinita).** Se attivi «Sincronizza le mie impostazioni», le tue impostazioni, i tuoi filtri, i tuoi siti e gli indirizzi delle liste che hai aggiunto (non i contatori) vengono salvati anche nell’archiviazione di sincronizzazione del tuo browser (`chrome.storage.sync`), così il browser può copiarli sugli altri tuoi computer connessi allo stesso account del browser (in Brave, Brave Sync). Insieme a esse viene salvato un codice casuale per ogni computer, che serve solo a evitare che un computer riapplichi le proprie modifiche; non identifica nient’altro. Questo passa dal servizio di sincronizzazione del tuo browser, con le sue condizioni sulla privacy; BlockBull e il suo sviluppatore non lo ricevono mai. Disattivando la sincronizzazione, tutto questo si ferma.

**Il tuo account Twitch.** BlockBull non legge, non salva e non invia mai la tua password, i tuoi cookie né il tuo token di accesso. I drop vengono riscattati premendo i pulsanti nella pagina di Twitch, all’interno della tua normale sessione del browser.

**Permessi.**

- `storage`: salva le tue impostazioni e i contatori sul tuo dispositivo e, solo se attivi la sincronizzazione, le tue impostazioni nell’archiviazione di sincronizzazione del browser.
- `alarms`: se attivi il riscatto dei drop (è disattivato per impostazione predefinita), controlla se ci sono drop da riscattare ogni pochi minuti.
- Accesso a `https://www.twitch.tv/*` e `https://player.twitch.tv/*` (il player di Twitch dentro altri siti): necessario per rimuovere la pubblicità dal player di Twitch, riscattare i drop, premere «Inizia a guardare» sugli avvisi sui contenuti se lo lasci attivo e mantenere la qualità quando la scheda è in background. Il pannello salva le ultime 20 note sulle pause pubblicitarie di Twitch e il progresso dei tuoi drop (letto dalla risposta che Twitch manda già alla tua pagina dell'inventario) in `chrome.storage.local`, sul tuo dispositivo.
- `declarativeNetRequestFeedback` (solo nelle copie caricate a mano in modalità sviluppatore; la versione del Chrome Web Store non lo richiede): mostra «Registro di questa scheda» nel pannello: quali indirizzi le regole hanno bloccato, lasciato passare o ripulito in quella scheda. Il registro resta in memoria solo per quella scheda (`chrome.storage.session`), non viene mai inviato e si cancella quando chiudi la scheda o il browser, o premi «Svuota».
- `declarativeNetRequest`: permette al browser di bloccare le richieste di pubblicità e tracker, di togliere dagli indirizzi i tag di tracciamento e di mostrare l’avviso sui malware, usando le liste di filtri incluse e le tue impostazioni.
- `contextMenus`: aggiunge «Nascondi questo elemento…» e «Rimuovi questo elemento» al menu del tasto destro.
- `scripting`: inserisce il CSS che nasconde i riquadri pubblicitari vuoti; quando premi "Nascondi un elemento", aggiunge il selettore di elementi a quella pagina; esegue gli script di pagina inclusi delle liste uBlock sui siti che indicano, e il blocco dei pop-up sui siti in cui lo hai attivato.
- `activeTab`: quando apri il pannello, conta le richieste bloccate nella pagina attuale. Il conteggio viene mostrato e non salvato.
- Accesso a tutti i siti web (`http://*/*`, `https://*/*`): necessario per nascondere i riquadri pubblicitari e applicare le tue impostazioni per singolo sito su qualsiasi sito che visiti. L’estensione non legge nient’altro dalle pagine.

**Minori.** BlockBull non è rivolta ai minori e non raccoglie dati da nessuno.

**Modifiche.** Se questa informativa cambia, la nuova versione verrà pubblicata allo stesso indirizzo con una nuova data.

**Contatti:** usa l’email dello sviluppatore indicata nella pagina di BlockBull sul Chrome Web Store.

---

## Português (Brasil)

Última atualização: 9 de dezembro de 2026

O BlockBull é uma extensão de navegador que bloqueia anúncios, rastreadores, avisos de cookies e outras chatices em sites, e permite que você oculte elementos da página e escreva seus próprios filtros. Em sites difíceis como a Twitch, ele também remove os anúncios das transmissões e pode resgatar seus drops (desativado por padrão). Ele não é afiliado, endossado nem patrocinado pela Twitch.

**O que coletamos: nada.** O BlockBull não coleta, vende nem compartilha nenhum dado pessoal. Ele não tem contas, nem análises, nem rastreamento, nem servidores próprios.

**O que fica no seu dispositivo.** Seus ajustes (bloqueio nos sites ativado/desativado, quais listas de filtros estão ativas, seus próprios filtros, incluindo os elementos que você ocultou, os sites em que você desativou o bloqueio, seus ajustes por site, bloqueio de anúncios da Twitch ativado/desativado, resgate de drops ativado/desativado, intervalo de verificação) e dois contadores (anúncios pulados, drops resgatados) são salvos no armazenamento de extensões do navegador (`chrome.storage.local`) no seu computador. Eles nunca saem do seu dispositivo, a menos que você ative “Sincronizar meus ajustes” (veja “Sincronização”). Desinstalar a extensão os apaga.

**Bloqueio de anúncios nos sites.** O BlockBull bloqueia anúncios e rastreadores com listas de filtros incluídas dentro da extensão: EasyList, EasyList Spanish, uBlock filters, EasyPrivacy, a lista de Peter Lowe, a Malicious URL Blocklist (URLhaus), o AdGuard URL Tracking filter e, se você as ativar, a Easylist Cookie List, a Fanboy's Annoyance List e as listas regionais (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Quando a extensão é instalada, a lista regional do idioma do seu navegador é ativada; o idioma é lido dentro do navegador e não é enviado a lugar nenhum. O próprio navegador as aplica (declarativeNetRequest), então o BlockBull não vê nem registra as páginas que você visita nem o que é bloqueado. Para ocultar caixas de anúncio vazias, um pequeno script em cada página lê os nomes (class e id) dos elementos da página e pergunta à extensão quais ocultar. Isso acontece dentro do seu navegador; nada é armazenado nem enviado. As listas incluídas só mudam quando a extensão é atualizada. O BlockBull só baixa uma lista se você mesmo adicionar uma pelo endereço dela (veja “Requisições de rede”); de uma lista assim, ele usa os filtros de bloqueio e de ocultação, nunca scripts de página. Quando você toca em "Ocultar um elemento", um seletor é adicionado somente àquela página; o nome do site e o elemento que você escolheu são salvos nos seus próprios filtros, no seu dispositivo. Alguns sites escondem conteúdo ou quebram quando detectam um bloqueador de anúncios, e outros, como o YouTube, colocam os anúncios nos próprios dados da página. Somente para esses sites, as listas de filtros do uBlock incluem pequenos scripts de página; eles vêm empacotados dentro da extensão, só rodam nos sites que as listas indicam, e só desativam o código de anúncios ou tiram os anúncios desses dados dentro do seu navegador; não salvam nem enviam nada. Endereços da lista de malware mostram uma página de aviso que faz parte da extensão, com botões para voltar ou para entrar mesmo assim; nada é enviado a lugar nenhum. A lista de links limpos remove etiquetas de rastreamento como utm_source ou fbclid dos endereços dentro do seu navegador. Quando você abre “Ajustes deste site” no painel, ele lê de quais outros sites a página atual carregou arquivos, para listá-los; essa lista não é armazenada, a menos que você escolha bloquear ou permitir algum deles. “Exportar backup” salva seus ajustes em um arquivo no seu computador, e “Importar backup” lê um arquivo que você escolher; nenhum dos dois envia nada. Os ajustes por site também podem desativar o JavaScript ou a ocultação de elementos em um site, e o “Modo avançado” permite bloquear ou permitir tipos de requisições e outros sites; essas são regras que o seu navegador aplica, mantidas no seu dispositivo.

**Requisições de rede.** O BlockBull faz somente estas requisições; em outros sites ele não faz nenhuma:

- `gql.twitch.tv`: para pedir uma versão sem anúncios da transmissão que você está assistindo. Essas requisições são anônimas. Elas não enviam cookies nem token de login.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: os servidores de vídeo da Twitch, para carregar essa versão sem anúncios.
- `www.twitch.tv/drops/inventory`: só se você ativar o resgate de drops: a página do seu inventário de drops, carregada de forma invisível dentro da aba da Twitch que você está assistindo (sem abrir abas nem janelas) para apertar os botões "Resgatar", exatamente como você faria à mão.
- O endereço de uma lista de filtros que você mesmo adiciona em “Listas de outras fontes”, somente quando você a adiciona ou toca em “Atualizar” (também quando você restaura um backup ou sincroniza a partir de um computador que tenha essas listas). A requisição não leva cookies nem dados sobre você; como em qualquer download, esse site vê o seu endereço IP.

Nada é enviado ao desenvolvedor nem a terceiros.

**Sincronização (desativada por padrão).** Se você ativar “Sincronizar meus ajustes”, seus ajustes, seus próprios filtros, seus sites e os endereços das listas que você adicionou (não os contadores) também são salvos no armazenamento de sincronização do próprio navegador (`chrome.storage.sync`), para que o navegador possa copiá-los para seus outros computadores conectados à mesma conta do navegador (no Brave, o Brave Sync). Junto com elas, é salvo um código aleatório de cada computador, que serve só para que um computador não reaplique as próprias alterações; ele não identifica mais nada. Isso passa pelo serviço de sincronização do seu navegador, sob os termos de privacidade dele; o BlockBull e seu desenvolvedor nunca o recebem. Desativar a sincronização interrompe isso.

**Sua conta da Twitch.** O BlockBull nunca lê, armazena nem envia sua senha, seus cookies ou seu token de login. Os drops são resgatados apertando os botões na própria página da Twitch, dentro da sua sessão normal do navegador.

**Permissões.**

- `storage`: salva seus ajustes e contadores no seu dispositivo e, somente se você ativar a sincronização, seus ajustes no armazenamento de sincronização do navegador.
- `alarms`: se você ativar o resgate de drops (vem desativado por padrão), verifica a cada poucos minutos se há drops para resgatar.
- Acesso a `https://www.twitch.tv/*` e `https://player.twitch.tv/*` (o player da Twitch dentro de outros sites): necessário para remover anúncios do player da Twitch, resgatar drops, clicar em “Começar a assistir” nos avisos de conteúdo se você deixar isso ligado e manter a qualidade quando a aba está em segundo plano. O painel guarda as 20 últimas notas sobre os intervalos de anúncios da Twitch e o progresso dos seus drops (lido da resposta que a Twitch já envia para a sua página de inventário) em `chrome.storage.local`, no seu dispositivo.
- `declarativeNetRequestFeedback` (só nas cópias carregadas à mão no modo desenvolvedor; a versão da Chrome Web Store não pede essa permissão): mostra “Registro desta aba” no painel: quais endereços as regras bloquearam, deixaram passar ou limparam nessa aba. O registro fica na memória só para essa aba (`chrome.storage.session`), nunca é enviado e é apagado quando você fecha a aba ou o navegador, ou clica em “Limpar”.
- `declarativeNetRequest`: permite que o navegador bloqueie requisições de anúncios e rastreadores, limpe etiquetas de rastreamento dos endereços e mostre o aviso de malware, usando as listas de filtros incluídas e seus próprios ajustes.
- `contextMenus`: adiciona “Ocultar este elemento…” e “Remover este elemento” ao menu do clique direito.
- `scripting`: insere o CSS que oculta caixas de anúncio vazias; quando você toca em "Ocultar um elemento", adiciona o seletor de elementos àquela página; executa os scripts de página empacotados das listas do uBlock nos sites que elas indicam, e o bloqueador de pop-ups nos sites em que você o ativou.
- `activeTab`: quando você abre o painel, conta as requisições bloqueadas na página atual. A contagem é mostrada e não é armazenada.
- Acesso a todos os sites (`http://*/*`, `https://*/*`): necessário para ocultar caixas de anúncio e aplicar seus ajustes por site em qualquer site que você visite. A extensão não lê mais nada das páginas.

**Crianças.** O BlockBull não é direcionado a crianças e não coleta dados de ninguém.

**Alterações.** Se esta política mudar, a nova versão será publicada neste mesmo endereço, com uma nova data.

**Contato:** use o e-mail do desenvolvedor exibido na página do BlockBull na Chrome Web Store.
