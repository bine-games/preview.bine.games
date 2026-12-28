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

function show(view) {
  for (const el of all('main>section')) el.hidden = el.id !== view
  if (view === 'gate') $('robot').src = '/mail.webp'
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

async function reviewer() {
  if (!key) return show('gate')
  if (!/^[a-f0-9]{32}\.[\w-]{43}$/.test(key)) return unavailable({ status: 403 })
  const data = await request('open', key, { page: activePage() })
  document.title = data.title + ' · Bine Games'
  $('titleArt').src = privateFile(data.logo)
  $('titleArt').alt = data.title
  $('poster').src = privateFile(data.poster)
  $('contextText').textContent = 'For ' + data.name
  $('tagline').textContent = data.details.tagline
  $('summary').textContent = data.details.description
  $('duration').textContent = data.details.duration
  $('version').textContent = 'v' + data.version
  $('winSize').textContent = 'ZIP · ' + Math.round(data.sizes.windows / 1048576) + ' MiB'
  $('linuxSize').textContent = 'TAR.GZ · ' + Math.round(data.sizes.linux / 1048576) + ' MiB'
  $('install').textContent =
    'Extract the entire archive. Launch ' +
    data.details.windows +
    ' on Windows or ' +
    data.details.linux +
    ' on Linux. Keep the data folder next to the game.'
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
      if ($('trailer').hidden) return
      video.src = privateFile(media.url)
      start.hidden = true
      video.hidden = false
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
    pending = null
  async function loadSlide(number) {
    const img = $('slide')
    $('deckSpinner').hidden = false
    try {
      if (Date.now() >= expiry) {
        pending ||= file('deck').finally(() => {
          pending = null
        })
        const deck = await pending
        if (!deck.pages?.length) throw new Error('Use the PDF button to open this edition.')
        pages = deck.pages.map(privateFile)
        expiry = Date.now() + (deck.expiresIn - 45) * 1000
      }
      index = Math.max(0, Math.min(number, pages.length - 1))
      $('prev').disabled = index === 0
      $('nextPage').disabled = index === pages.length - 1
      $('pageCount').textContent = index + 1 + ' / ' + pages.length
      img.alt = data.title + ' pitch deck, slide ' + (index + 1) + ' of ' + pages.length
      img.onload = () => {
        $('deckSpinner').hidden = true
      }
      img.onerror = () => {
        expiry = 0
        $('deckSpinner').hidden = true
        $('reviewError').textContent = 'Slide unavailable. Use the PDF button to open the deck.'
      }
      if (img.src === pages[index] && img.complete) $('deckSpinner').hidden = true
      else img.src = pages[index]
    } catch (e) {
      $('deckSpinner').hidden = true
      fail(e)
    }
  }
  $('prev').onclick = () => loadSlide(index - 1)
  $('nextPage').onclick = () => loadSlide(index + 1)
  const modal = $('slideModal')
  function expand() {
    if (modal.open) return modal.close()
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
    $('trailer').hidden = page !== 'trailer'
    $('build').hidden = page !== 'build'
    $('pitch').hidden = page !== 'deck'
    if (page === 'deck') loadSlide(index)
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
  guide: 'Play guide',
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
    $('logout').hidden = true
    show('waiting')
    if (token) await request('signout', token).catch(() => {})
    location.replace('/admin')
  }
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) logout()
  })
  $('logout').onclick = logout
  function invitationCard(inv, expanded) {
    const card = el('details')
    card.open = expanded
    card.dataset.invite = inv.id
    const title = el('summary')
    const heading = el('div')
    heading.append(el('h3', '', inv.name), el('small', '', (editions[inv.edition] || inv.edition) + ' deck'))
    const recent = inv.events[0]
    const status = inv.revoked ? 'Revoked' : recent ? 'Used' : 'Ready'
    const last = el('div', 'last')
    last.append(
      el('small', '', inv.revoked ? 'Revoked' : recent ? eventName(recent) : 'Created'),
      date(inv.revoked || recent?.time || inv.created),
    )
    title.append(heading, el('span', 'status ' + status.toLowerCase(), status), last, icon('next'))
    card.append(title)
    if (!inv.revoked) {
      const actions = el('div', 'actions')
      for (const page of tabs) {
        const label = page === 'deck' ? 'deck' : page
        const url = site + '/' + page + '#' + inv.token
        const btn = el('button', 'button', 'Copy ' + label + ' link')
        btn.prepend(icon('copy'))
        btn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(url)
            notify('Copied the ' + label + ' link for ' + inv.name)
          } catch {
            window.prompt('Copy this private link', url)
          }
        }
        actions.append(btn)
      }
      const revoke = el('button', 'quiet', 'Revoke access')
      revoke.onclick = () => {
        selected = inv
        $('revokeText').textContent =
          'All three links for ' + inv.name + ' will stop granting access immediately.'
        $('revokeError').textContent = ''
        $('revokeModal').showModal()
      }
      actions.append(revoke)
      card.append(actions)
    }
    if (inv.firstAccess)
      card.append(el('p', 'caption', 'First access in the past 30 days · ' + date(inv.firstAccess)))
    const head = el('div', 'eventHead')
    head.append(el('h3', '', 'Recent access'))
    card.append(head)
    const events = el('div', 'events')
    const wait = new Map()
    for (const entry of inv.events) {
      const line = el('div', 'event')
      const stamp = el('time', '', date(entry.time))
      stamp.dateTime = new Date(entry.time).toISOString()
      stamp.title = stamp.dateTime
      const label = el('span', '', entry.size ? 'Requested' : 'Access granted')
      if (entry.size) wait.set(entry.ref, { label, size: entry.size })
      line.append(stamp, el('span', '', eventName(entry)), label)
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
    card.append(events)
    return card
  }
  function render(openId) {
    const q = $('search').value.toLowerCase().trim()
    const rows = invites.filter((i) => i.name.toLowerCase().includes(q))
    const opened = new Set([...all('#invitations details[open]')].map((i) => i.dataset.invite))
    $('invitations').replaceChildren(
      ...rows.map((inv) => invitationCard(inv, inv.id === openId || opened.has(inv.id))),
    )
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
  $('refresh').onclick = async () => {
    $('refresh').disabled = true
    try {
      await refresh()
      notify('Invitations updated')
    } catch (error) {
      $('adminError').textContent = error.message
    } finally {
      $('refresh').disabled = false
    }
  }
  $('search').oninput = () => render()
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
      $('search').value = ''
      $('createModal').close()
      render(invite.id)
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
      invites = invites.map((v) => (v.id === invite.id ? { ...invite, events: v.events } : v))
      $('revokeModal').close()
      render()
      notify('Invitation revoked')
    } catch (error) {
      $('revokeError').textContent = error.message
    } finally {
      $('confirmRevoke').disabled = false
    }
  }
}

for (const button of all('[data-close]')) button.onclick = () => button.closest('dialog').close()
$('privacy').onclick = () => $('privacyModal').showModal()
$('retry').onclick = () => location.reload()
if (window.top !== window.self) unavailable({ status: 403 })
else if (activePage() === 'admin') admin()
else reviewer().catch(unavailable)
