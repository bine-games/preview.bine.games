const api = 'https://faas-fra1-afec6ce7.doserverless.co/api/v1/web/fn-2c5f27a4-7762-4a9e-bf21-0de65383a96d/preview/access'
const $ = (id) => document.getElementById(id)
const all = (selector) => document.querySelectorAll(selector)
const site = 'https://preview.bine.games'
const tabs = ['trailer', 'deck', 'build']
let key = window.location.hash.slice(1)
const activePage = () => location.pathname.split('/')[1] || 'trailer'

async function request(action, credential, data = {}) {
  let response
  try {
    response = await fetch(api, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, key: credential, ...data }),
      signal: AbortSignal.timeout(32000),
    })
  } catch {
    throw new Error('The preview couldn’t connect. Check your connection and try again.')
  }
  const json = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && ['list', 'create', 'revoke', 'transfers'].includes(action))
      location.replace('/admin')
    const error = new Error(json.error || 'The preview is temporarily unavailable. Please try again.')
    error.status = response.status
    throw error
  }
  return json
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const moves = new WeakMap()
function motion(node, name) {
  if (reducedMotion.matches || document.hidden || !node?.getClientRects().length) return Promise.resolve()
  node.classList.remove('arriving', 'leaving')
  node.classList.add(name)
  const animation = node.getAnimations().find((effect) => effect.animationName === name)
  return (animation?.finished.catch(() => {}) || Promise.resolve()).then(() => {
    if (!node.getAnimations().some((effect) => effect !== animation && effect.animationName === name))
      node.classList.remove(name)
  })
}

// Coalesce rapid tab and history changes. Only the last destination replaces the outgoing view.
function switchView(host, from, to, apply, instant = false) {
  const active = moves.get(host)
  if (active) {
    if (!instant) {
      active.to = to
      active.apply = apply
      return
    }
    moves.delete(host)
    from?.classList.remove('leaving', 'arriving')
  }
  if (instant || from === to || reducedMotion.matches || document.hidden) {
    apply()
    return
  }
  const state = { to, apply }
  const enter = () => {
    if (moves.get(host) !== state) return
    moves.delete(host)
    state.apply()
    motion(state.to, 'arriving')
  }
  moves.set(host, state)
  if (from && from.getClientRects().length && (from.id !== 'waiting' || performance.now() > 350))
    motion(from, 'leaving').then(enter)
  else enter()
}
function show(view) {
  const previous = document.querySelector('main>section:not([hidden])')
  if (view === 'gate') $('robot').src = '/mail.webp'
  switchView(
    document.querySelector('main'),
    previous,
    $(view),
    () => {
      for (const section of all('main>section')) section.hidden = section.id !== view
    },
    view === 'waiting',
  )
}
async function dismiss(dialog) {
  if (!dialog.open || dialog.classList.contains('leaving')) return
  await motion(dialog, 'leaving')
  if (dialog.open) dialog.close()
}

function privateFile(url) {
  if (new URL(url).origin !== 'https://bine-publisher-preview.fra1.digitaloceanspaces.com') {
    throw new Error('This file couldn’t be verified.')
  }
  return url
}

function unavailable(error) {
  if ($('slideModal').open) $('slideModal').close()
  $('video').pause()
  $('gateLabel').textContent = 'Private preview'
  const gone = error.status === 403
  $('gateTitle').textContent = gone ? 'Invitation unavailable' : 'Let’s try again'
  $('gateText').textContent = gone
    ? 'Check that you opened the full invitation link. If you need a new one, please contact us.'
    : error.message
  $('retry').hidden = gone
  $('home').hidden = !gone
  $('home').href = 'mailto:contact@bine.games'
  $('home').firstChild.nodeValue = 'Contact Bine Games '
  show('gate')
}

// A local tab preference only. Never put an invitation or publisher name in storage.
function wantsOpening() {
  if (document.hidden || reducedMotion.matches || !Element.prototype.animate) return false
  try {
    return !sessionStorage.getItem('opening-seen')
  } catch {
    return false
  }
}

function playOpening(url) {
  try {
    sessionStorage.setItem('opening-seen', '1')
  } catch {
    return
  }
  const cover = $('opening')
  const mark = $('openingMark')
  const image = $('openingImage')
  const destination = $('titleArt')
  const content = all('body > header, body > main, body > footer')
  const events = new AbortController()
  const on = (node, type, fn) => node.addEventListener(type, fn, { signal: events.signal })
  let flight
  let timer
  function finish() {
    if (events.signal.aborted) return
    events.abort()
    clearTimeout(timer)
    flight?.cancel()
    for (const section of content) section.inert = false
    document.documentElement.classList.remove('assembling')
    cover.hidden = true
    cover.classList.remove('landing', 'playing')
    image.removeAttribute('src')
  }
  function dock() {
    // Read both positions after fonts, the requested panel and mobile layout have settled.
    const from = mark.getBoundingClientRect()
    const to = destination.getBoundingClientRect()
    cover.classList.add('landing')
    const dx = to.x + to.width / 2 - from.x - from.width / 2
    const dy = to.y + to.height / 2 - from.y - from.height / 2
    const hasTarget = to.width && to.height && to.bottom > 0 && to.top < innerHeight
    flight = mark.animate(
      hasTarget
        ? [{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${to.width / from.width})` }]
        : [{ opacity: 1 }, { opacity: 0 }],
      { duration: 540, easing: 'cubic-bezier(.55,0,.15,1)', fill: 'forwards' },
    )
    flight.finished.then(finish, finish)
    timer = setTimeout(finish, 720)
  }
  on(cover, 'click', finish)
  on(window, 'keydown', (event) => {
    if (['Escape', 'Enter', ' '].includes(event.key)) event.preventDefault()
    finish()
  })
  on(window, 'popstate', finish)
  on(window, 'pagehide', finish)
  on(document, 'visibilitychange', finish)
  on(reducedMotion, 'change', finish)
  on(window, 'resize', () => {
    if (flight) finish()
  })
  on(image, 'error', finish)
  on(image, 'load', () => {
    clearTimeout(timer)
    if (document.hidden || reducedMotion.matches) return finish()
    cover.classList.add('playing')
    timer = setTimeout(dock, 1770)
  })
  // Never let a slow or missing optional image hold the invitation open.
  timer = setTimeout(finish, 1000)
  document.documentElement.classList.add('assembling')
  for (const section of content) section.inert = true
  cover.hidden = false
  image.src = url
}

async function reviewer() {
  if (!key) return show('gate')
  if (!/^[a-f0-9]{32}\.[\w-]{43}$/.test(key)) return unavailable({ status: 403 })
  const opening = wantsOpening()
  const data = await request('open', key, { page: activePage(), opening })
  document.title = data.title + ' · Bine Games'
  $('titleArt').src = privateFile(data.logo)
  $('titleArt').alt = data.title
  $('poster').src = privateFile(data.poster)
  $('contextText').textContent = 'For ' + data.name
  $('tagline').textContent = data.details.tagline
  $('summary').textContent = data.details.description
  $('duration').textContent = data.details.duration
  const deckSize = (bytes) => (bytes / 1048576).toFixed(1) + ' MiB'
  $('pdfSize').textContent = deckSize(data.sizes.deck)
  $('powerPoint').hidden = !data.sizes.pptx
  if (data.sizes.pptx) $('pptxSize').textContent = 'Animated · ' + deckSize(data.sizes.pptx)
  $('version').textContent = 'v' + data.version
  $('winSize').textContent = 'ZIP · ' + Math.round(data.sizes.windows / 1048576) + ' MiB'
  $('linuxSize').textContent = 'TAR.GZ · ' + Math.round(data.sizes.linux / 1048576) + ' MiB'
  $('install').textContent =
    'Extract the full archive, then run ' +
    data.details.windows +
    ' on Windows or ' +
    data.details.linux +
    ' on Linux.'
  const file = (asset, download = false) => request('file', key, { asset, download, version: data.version })
  const fail = (error) => {
    if (error.status === 403) return unavailable(error)
    $('reviewError').textContent = error.message
  }
  const video = $('video')
  const start = $('start')
  start.onclick = async () => {
    $('reviewError').textContent = ''
    start.disabled = true
    try {
      const media = await file('trailer')
      if ($('trailer').hidden || $('trailer').classList.contains('leaving')) return
      video.poster = $('poster').src
      video.src = privateFile(media.url)
      start.hidden = true
      video.hidden = false
      motion(video, 'arriving')
      await video.play().catch(() => {}) // Safari can require a second tap on native controls.
    } catch (e) {
      fail(e)
    } finally {
      start.disabled = false
    }
  }
  video.onerror = () => {
    start.hidden = false
    video.hidden = true
    $('reviewError').textContent = 'Try playing again or download the MP4 to watch it locally.'
  }
  for (const button of all('[data-file]')) {
    button.onclick = async () => {
      const asset = button.dataset.file
      const download = button.hasAttribute('data-download')
      const inline = ['gameplay', 'guide'].includes(asset)
      const tab = inline && window.open('about:blank', '_blank')
      if (tab) tab.opener = null
      $('reviewError').textContent = ''
      button.disabled = true
      try {
        const result = await file(asset, download)
        const target = privateFile(result.url)
        if (tab) tab.location.replace(target)
        else window.location.assign(target)
      } catch (e) {
        if (tab) tab.close()
        fail(e)
      } finally {
        button.disabled = false
      }
    }
  }

  let pages = [],
    index = 0,
    expiry = 0,
    pending = null,
    slideRequest = 0
  async function loadSlide(number) {
    const requestId = ++slideRequest
    const spinner = $('deckSpinner')
    spinner.hidden = false
    try {
      if (Date.now() >= expiry) {
        pending ||= file('deck').finally(() => {
          pending = null
        })
        const deck = await pending
        if (requestId !== slideRequest) return
        if (!deck.pages?.length) throw new Error('Use the PDF button to open this edition.')
        pages = deck.pages.map(privateFile)
        expiry = Date.now() + (deck.expiresIn - 45) * 1000
      }
      index = Math.max(0, Math.min(number, pages.length - 1))
      $('prev').disabled = index === 0
      $('nextPage').disabled = index === pages.length - 1
      const previous = $('slide')
      if (previous.src !== pages[index] || !previous.naturalWidth) {
        // Keep the previous slide in place until the next image has decoded.
        const image = new Image()
        image.src = pages[index]
        await image.decode()
        if (requestId !== slideRequest) return
        image.alt = data.title + ' pitch deck, slide ' + (index + 1) + ' of ' + pages.length
        image.id = 'slide'
        image.onclick = expand
        previous.replaceWith(image)
        if (previous.naturalWidth && !reducedMotion.matches) {
          previous.removeAttribute('id')
          previous.alt = ''
          previous.onclick = null
          previous.className = 'oldSlide'
          image.after(previous)
          motion(previous, 'leaving').then(() => previous.remove())
        } else motion(image, 'arriving')
      }
      $('pageCount').textContent = index + 1 + ' / ' + pages.length
      $('reviewError').textContent = ''
    } catch (error) {
      if (requestId !== slideRequest) return
      expiry = 0
      if (error.name === 'EncodingError')
        fail(new Error('Slide unavailable. Use the PDF button to open the deck.'))
      else fail(error)
    } finally {
      if (requestId === slideRequest) spinner.hidden = true
    }
  }
  $('prev').onclick = () => loadSlide(index - 1)
  $('nextPage').onclick = () => loadSlide(index + 1)
  const modal = $('slideModal')
  function expand() {
    if (modal.open) return dismiss(modal)
    modal.append($('reader'))
    $('expand').setAttribute('aria-label', 'Close expanded slides')
    $('expand').querySelector('use').setAttribute('href', '#close')
    modal.showModal()
  }
  modal.onclose = () => {
    $('pitch').append($('reader'))
    $('expand').setAttribute('aria-label', 'Expand slides')
    $('expand').querySelector('use').setAttribute('href', '#fullIcon')
    $('expand').focus({ preventScroll: true })
  }
  $('expand').onclick = $('slide').onclick = expand
  document.addEventListener('keydown', (e) => {
    if ($('pitch').hidden || $('privacyModal').open) return
    if (e.key === 'ArrowRight') $('nextPage').click()
    if (e.key === 'ArrowLeft') $('prev').click()
  })
  let touch = null
  $('slideStage').ontouchstart = (e) => {
    touch = e.touches.length === 1 ? e.touches[0] : null
  }
  $('slideStage').ontouchend = (e) => {
    if (!touch || e.touches.length || e.changedTouches.length !== 1) return
    const dx = e.changedTouches[0].clientX - touch.clientX
    const dy = e.changedTouches[0].clientY - touch.clientY
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.7) loadSlide(index + Math.sign(-dx))
    touch = null
  }
  function selectPage() {
    const page = tabs.includes(activePage()) ? activePage() : tabs[0]
    if (modal.open) modal.close()
    if (page !== 'trailer') video.pause()
    $('reviewError').textContent = ''
    for (const a of all('nav a')) {
      if (a.dataset.page === page) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    }
    const panels = { trailer: $('trailer'), deck: $('pitch'), build: $('build') }
    const current = Object.values(panels).find((panel) => !panel.hidden)
    const incoming = panels[page]
    if (page === 'deck' && current !== incoming) loadSlide(index)
    switchView(
      $('tabs'),
      current,
      incoming,
      () => {
        for (const panel of Object.values(panels)) panel.hidden = panel !== incoming
      },
      !current,
    )
  }
  for (const link of all('nav a')) {
    link.href = '/' + link.dataset.page + '#' + key
    link.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      if (location.href !== link.href) history.pushState({}, '', link.href)
      selectPage()
    }
  }
  window.onpopstate = selectPage
  window.onhashchange = () => {
    if (location.hash.slice(1) !== key) window.location.reload()
  }
  selectPage()
  show('review')
  if (opening && data.opening && wantsOpening()) {
    // Optional title animation must never replace working materials with an error page.
    try {
      playOpening(privateFile(data.opening))
    } catch {
      $('opening').hidden = true
      document.documentElement.classList.remove('assembling')
      for (const section of all('body > header, body > main, body > footer')) section.inert = false
    }
  }
}

const el = (tag, cls, text) => {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  if (text !== undefined) item.textContent = text
  return item
}
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const use = document.createElementNS(ns, 'use')
  use.setAttribute('href', '#' + id)
  svg.append(use)
  svg.setAttribute('aria-hidden', 'true')
  return svg
}
let toastTimer
function notify(message) {
  clearTimeout(toastTimer)
  $('toast').textContent = message
  $('toast').hidden = false
  toastTimer = setTimeout(() => {
    $('toast').hidden = true
  }, 2600)
}
const fmt = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const date = (x) => fmt.format(new Date(x))
const names = {
  access: 'Invitation opened',
  slides: 'Deck viewer',
  deck: 'Deck PDF',
  pptx: 'Deck PowerPoint',
  guide: 'Setup notes',
  trailer: 'Trailer stream',
  mp4: 'Trailer MP4',
  gameplay: 'Gameplay notice',
  checksums: 'SHA-256',
  windows: 'Windows build',
  linux: 'Linux build',
}
function eventName(entry) {
  const pages = { trailer: 'Trailer link opened', deck: 'Deck link opened', build: 'Build link opened' }
  return pages[entry.page] || names[entry.asset] || entry.asset
}
function decodeBytes(s) {
  return Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
}
function encodeBytes(value) {
  return btoa(String.fromCharCode(...new Uint8Array(value)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
async function usePasskey(options, create) {
  if (!window.PublicKeyCredential || !navigator.credentials)
    throw new Error('Open this page in a browser that supports passkeys.')
  const publicKey = { ...options, challenge: decodeBytes(options.challenge) }
  if (options.allowCredentials)
    publicKey.allowCredentials = options.allowCredentials.map((descriptor) => ({
      ...descriptor,
      id: decodeBytes(descriptor.id),
    }))
  if (options.user) publicKey.user = { ...options.user, id: decodeBytes(options.user.id) }
  const credential = await navigator.credentials[create ? 'create' : 'get']({ publicKey })
  if (!credential) throw new Error('No passkey was selected. Try again.')
  if (credential.toJSON) return credential.toJSON()
  const response = {}
  for (const field of [
    'clientDataJSON',
    'attestationObject',
    'authenticatorData',
    'signature',
    'userHandle',
  ]) {
    if (credential.response[field]) response[field] = encodeBytes(credential.response[field])
  }
  return { type: credential.type, id: credential.id, rawId: encodeBytes(credential.rawId), response }
}

function admin() {
  let setup = /^setup=[A-Za-z0-9_-]{43}$/.test(key) ? key.slice(6) : ''
  if (location.hash) history.replaceState(null, '', '/admin')
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#setup=')) location.reload()
  })
  key = ''
  let createPasskey = Boolean(setup)
  let owner = '',
    invites = [],
    editions = {},
    selected = null,
    timeout
  $('contextText').textContent = 'Studio access'
  $('gateTitle').textContent = setup ? 'Set up your passkey' : 'Manage invitations'
  $('gateText').textContent = setup
    ? 'Save the Bine Games passkey in 1Password or your preferred password manager. Then sign in once to confirm it works.'
    : 'Use your Bine Games passkey to create private links and manage publisher access.'
  if (setup) $('passkeyText').textContent = 'Create passkey'
  $('home').hidden = true
  $('login').hidden = false
  show('gate')

  async function logout() {
    const token = owner
    owner = ''
    invites = []
    selected = null
    clearTimeout(timeout)
    $('invitations').replaceChildren()
    $('invitationContent').replaceChildren()
    for (const dialog of all('dialog[open]')) dialog.close()
    document.title = 'Private preview · Bine Games'
    $('logout').hidden = true
    show('waiting')
    if (token) await request('signout', token).catch(() => {})
    location.replace('/admin')
  }
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) logout()
  })
  $('logout').onclick = logout
  const listSession = crypto.randomUUID()
  history.scrollRestoration = 'manual'
  const nativeNavigation = (e) => e.ctrlKey || e.shiftKey || e.metaKey || e.altKey || e.button !== 0
  const detailPath = (id) => '/admin/invitations/' + id
  const editionName = (inv) => (editions[inv.edition] || inv.edition) + ' deck'

  function statusBadge(inv) {
    const value = inv.revoked ? 'Revoked' : inv.events.length ? 'Used' : 'Ready'
    return el('span', 'status ' + value.toLowerCase(), value)
  }
  function invitationRow(inv) {
    const link = el('a', 'inviteRow')
    link.href = detailPath(inv.id)
    link.dataset.invite = inv.id
    const heading = el('div')
    heading.append(el('h2', '', inv.name), el('small', '', editionName(inv)))
    const recent = inv.events[0]
    const last = el('div', 'last')
    last.append(
      el('small', '', inv.revoked ? 'Revoked' : recent ? eventName(recent) : 'Created'),
      date(inv.revoked || recent?.time || inv.created),
    )
    link.append(heading, statusBadge(inv), last, icon('next'))
    link.onclick = (e) => {
      if (nativeNavigation(e)) return
      e.preventDefault()
      openInvitation(inv.id)
    }
    return link
  }
  function linkButton(inv, page) {
    const [image, name] = {
      trailer: ['play', 'Trailer'],
      deck: ['deck', 'Pitch deck'],
      build: ['game', 'PC build'],
    }[page]
    const btn = el('button', 'linkButton')
    btn.setAttribute('aria-label', 'Copy ' + page + ' link')
    const label = el('span', 'copyLabel', 'Copy link')
    label.append(icon('copy'))
    btn.append(icon(image), el('span', 'linkName', name), label)
    const url = site + '/' + page + '#' + inv.token
    btn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url)
        notify('Copied the ' + page + ' link for ' + inv.name)
      } catch {
        window.prompt('Copy this private link', url)
      }
    }
    return btn
  }
  function renderDetail(inv) {
    const content = $('invitationContent')
    const title = el('h1', '', inv?.name || 'Invitation unavailable')
    title.tabIndex = -1
    if (!inv) {
      content.replaceChildren(
        title,
        el('p', 'caption', 'Return to all invitations to find the current links.'),
      )
      return
    }
    const heading = el('div', 'row detailHeading')
    heading.append(title, statusBadge(inv))
    const meta = el('p', 'detailMeta', editionName(inv) + ' · ' + $('release').textContent)
    content.replaceChildren(heading, meta)
    if (!inv.revoked) {
      const actions = el('div', 'actions')
      actions.append(...tabs.map((page) => linkButton(inv, page)))
      content.append(actions)
    } else {
      content.append(
        el(
          'p',
          'revokedNote',
          'Access revoked ' + date(inv.revoked) + '. These links no longer grant access.',
        ),
      )
    }
    const activity = el('section', 'activity')
    const head = el('div', 'eventHead')
    head.append(el('h2', '', 'Recent access'))
    activity.append(head)
    if (inv.firstAccess)
      activity.append(el('p', 'firstSeen', 'First access in the past 30 days · ' + date(inv.firstAccess)))
    const events = el('div', 'events')
    const wait = new Map()
    for (const entry of inv.events) {
      const line = el('div', 'event')
      const stamp = el('time', '', date(entry.time))
      stamp.dateTime = new Date(entry.time).toISOString()
      stamp.title = stamp.dateTime
      const label = el('span', '', entry.size ? 'Requested' : 'Access granted')
      if (entry.size) wait.set(entry.ref, { label, size: entry.size })
      line.append(el('span', 'eventName', eventName(entry)), stamp, label)
      events.append(line)
    }
    if (inv.events.length === 50)
      events.append(el('p', 'caption', 'Showing up to 50 recent records from the past 30 days.'))
    if (!inv.events.length) events.append(el('p', 'caption', 'No recorded access in the past 30 days.'))
    if (wait.size) {
      const button = el('button', 'quiet', 'Check file transfers')
      const help = el(
        'p',
        'caption',
        'Transfer logs can take two hours or more to arrive. Checks cover the latest batches from the past two days.',
      )
      button.onclick = async () => {
        button.disabled = true
        button.textContent = 'Checking…'
        try {
          const { bytesSent } = await request('transfers', owner, { refs: [...wait.keys()] })
          for (const [ref, { label, size }] of wait) {
            const bytes = bytesSent[ref] || 0
            label.textContent = bytes === size ? 'File served' : bytes > 0 ? 'Partial transfer' : 'Requested'
          }
          help.textContent =
            'Checked recent storage logs. “File served” means the full file was sent in one response. Multiple ranges can show as partial. Missing, delayed or ambiguous transfers stay as requested.'
        } catch (error) {
          help.textContent = error.message
        } finally {
          button.disabled = false
          button.textContent = 'Check file transfers'
        }
      }
      head.append(button)
      events.append(help)
    }
    activity.append(events)
    const manage = el('div', 'row manageInvite')
    manage.append(el('span', '', 'Created ' + date(inv.created)))
    if (!inv.revoked) {
      const revoke = el('button', 'quiet', 'Revoke access')
      revoke.onclick = () => {
        selected = inv
        $('revokeText').textContent =
          'All three links for ' + inv.name + ' will stop granting access immediately.'
        $('revokeError').textContent = ''
        $('revokeModal').showModal()
      }
      manage.append(revoke)
    }
    content.append(activity, manage)
  }
  function renderList() {
    const q = $('search').value.toLowerCase().trim()
    const rows = invites.filter((i) => i.name.toLowerCase().includes(q))
    $('invitations').replaceChildren(...rows.map(invitationRow))
    if (!rows.length)
      $('invitations').append(
        el(
          'p',
          'empty',
          q
            ? 'No matching invitations.'
            : 'Create an invitation to get private links for your first publisher.',
        ),
      )
  }
  function render(navigate = false) {
    const previous = $('invitationList').hidden ? $('invitationPage') : $('invitationList')
    const match = location.pathname.match(/^\/admin\/invitations\/([a-f0-9]{32})\/?$/)
    const detail = Boolean(match)
    const target = detail ? $('invitationPage') : $('invitationList')
    switchView(
      $('admin'),
      previous,
      target,
      () => {
        if (!owner) return
        $('invitationList').hidden = detail
        $('invitationPage').hidden = !detail
        $('adminError').textContent = ''
        document.title = (detail ? 'Invitation' : 'Invitations') + ' · Bine Games'
        if (detail) renderDetail(invites.find((i) => i.id === match[1]))
        else {
          $('invitationContent').replaceChildren()
          renderList()
        }
        if (!navigate) return
        const returning = !detail && history.state?.listSession === listSession
        const row = returning && [...all('.inviteRow')].find((r) => r.dataset.invite === history.state.row)
        const target =
          row || $('admin').querySelector(detail ? '#invitationContent h1' : '#invitationList h1')
        target.focus({ preventScroll: true })
        window.scrollTo(0, returning ? history.state.scroll : 0)
      },
      !navigate && !moves.has($('admin')),
    )
  }
  function openInvitation(id) {
    history.replaceState({ listSession, row: id, scroll: window.scrollY }, '', '/admin')
    history.pushState({ fromList: listSession }, '', detailPath(id))
    render(true)
  }
  $('backToList').onclick = (e) => {
    if (nativeNavigation(e)) return
    e.preventDefault()
    if (history.state?.fromList === listSession) history.back()
    else {
      history.replaceState(null, '', '/admin')
      render(true)
    }
  }
  window.addEventListener('popstate', () => {
    if (!owner) return
    for (const dialog of all('dialog[open]')) dialog.close()
    render(true)
  })
  async function refresh() {
    const result = await request('list', owner)
    invites = result.invites
    editions = result.editions
    $('release').textContent = 'PC preview · ' + result.version
    $('edition').replaceChildren(...Object.entries(editions).map(([value, name]) => new Option(name, value)))
    $('edition').value = 'deck'
    $('adminError').textContent = ''
    render()
  }
  // Prepare the challenge ahead of the tap so Safari can invoke the provider
  // directly from the user's gesture, even on a slow connection.
  let prepared = null
  let preparing = false
  async function preparePasskey() {
    const btn = $('passkey')
    if (preparing || owner) return
    preparing = true
    btn.disabled = true
    prepared = null
    try {
      const start = Date.now()
      const result = createPasskey
        ? await request('setup-options', setup)
        : await request('signin-options', setup, { selectPasskey: true })
      prepared = { ...result, until: start + 100000 }
    } catch (error) {
      $('loginError').textContent = error.message
    } finally {
      preparing = false
      btn.disabled = false
    }
  }
  preparePasskey()
  $('login').onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('passkey')
    $('loginError').textContent = ''
    if (!prepared || prepared.until <= Date.now()) {
      await preparePasskey()
      if (prepared) $('loginError').textContent = 'Ready. Tap the button again to continue.'
      return
    }
    const { publicKey, ticket } = prepared
    prepared = null
    btn.disabled = true
    try {
      const credential = await usePasskey(publicKey, createPasskey)
      if (createPasskey) {
        await request('setup', setup, { credential })
        createPasskey = false
        $('gateTitle').textContent = 'Confirm your passkey'
        $('gateText').textContent = 'Sign in with the passkey you just saved to finish setup.'
        $('passkeyText').textContent = 'Sign in with a passkey'
        return
      }
      const result = await request('signin', setup, { credential, ticket })
      setup = ''
      owner = result.session
      timeout = setTimeout(logout, result.expiresIn * 1000)
      await refresh()
      $('logout').hidden = false
      show('admin')
    } catch (error) {
      if (owner) return logout()
      $('loginError').textContent =
        error.name === 'NotAllowedError' || error.name === 'AbortError'
          ? 'Sign-in didn’t finish. Choose the Bine Games passkey in your password manager.'
          : error.message
    } finally {
      if (!owner) await preparePasskey()
      else btn.disabled = false
    }
  }
  $('refresh').onclick = $('detailRefresh').onclick = async () => {
    $('refresh').disabled = $('detailRefresh').disabled = true
    try {
      await refresh()
      notify('Invitations updated')
    } catch (error) {
      $('adminError').textContent = error.message
    } finally {
      $('refresh').disabled = $('detailRefresh').disabled = false
    }
  }
  $('search').oninput = renderList
  $('newInvite').onclick = () => {
    $('publisher').value = ''
    $('edition').value = 'deck'
    $('createError').textContent = ''
    $('createModal').showModal()
    $('publisher').focus()
  }
  $('publisher').oninput = () => {
    const normalize = (value) => value.replace(/\s/g, '').toLowerCase()
    const exact = Object.entries(editions).find(
      ([, name]) => normalize(name) === normalize($('publisher').value),
    )
    $('edition').value = exact?.[0] || 'deck'
  }
  $('create').onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('create').querySelector('button')
    btn.disabled = true
    try {
      const { invite } = await request('create', owner, {
        name: $('publisher').value,
        edition: $('edition').value,
      })
      invites.unshift({ ...invite, events: [] })
      await dismiss($('createModal'))
      if (owner) openInvitation(invite.id)
      notify('Links ready. Nothing has been sent.')
    } catch (error) {
      $('createError').textContent = error.message
    } finally {
      btn.disabled = false
    }
  }
  $('confirmRevoke').onclick = async () => {
    $('confirmRevoke').disabled = true
    try {
      const { invite } = await request('revoke', owner, { id: selected.id })
      invites = invites.map((v) =>
        v.id === invite.id ? { ...invite, events: v.events, firstAccess: v.firstAccess } : v,
      )
      selected = null
      await dismiss($('revokeModal'))
      render()
      motion($('invitationContent'), 'arriving')
      notify('Invitation revoked')
    } catch (error) {
      $('revokeError').textContent = error.message
    } finally {
      $('confirmRevoke').disabled = false
    }
  }
}

for (const button of all('[data-close]')) button.onclick = () => dismiss(button.closest('dialog'))
for (const dialog of all('dialog'))
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss(dialog)
  })
$('privacy').onclick = () => $('privacyModal').showModal()
$('retry').onclick = () => location.reload()
if (window.top !== window.self) unavailable({ status: 403 })
else if (activePage() === 'admin') admin()
else reviewer().catch(unavailable)
