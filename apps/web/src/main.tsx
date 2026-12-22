import type { Lang, Me } from '@byggvir/shared'

import { render } from 'preact'
import { LocationProvider, Route, Router, useLocation } from 'preact-iso'
import { useEffect, useState } from 'preact/hooks'

import type { Say } from './strings.ts'

import { api } from './api.ts'
import './app.css'
import { Categories } from './pages/categories.tsx'
import { Changelog } from './pages/changelog.tsx'
import { Editor } from './pages/editor.tsx'
import { Foods } from './pages/foods.tsx'
import { Home } from './pages/home.tsx'
import { Link } from './pages/link.tsx'
import { Join, Login } from './pages/login.tsx'
import { People } from './pages/people.tsx'
import { Settings } from './pages/settings.tsx'
import { sayIn } from './strings.ts'
import { runTimers } from './timers.ts'

export interface Shared {
  me: Me
  say: Say
  lang: Lang
  reload: () => Promise<void>
}

const Nav = ({ me, say, reload }: Shared) => {
  const { url } = useLocation()
  const link = (href: string, label: string, unread = 0) => (
    <a href={href} class={url === href || (href !== '/app/' && url.startsWith(href)) ? 'on' : ''}>
      {label}
      {unread === 0 ? null : (
        <span class="count" role="img" aria-label={`${unread} ${say('changelog_unread')}`}>
          {unread}
        </span>
      )}
    </a>
  )

  return (
    <header class="top appnav">
      <a class="brand" href="/">
        <img src="/icon.svg" alt="" width="28" height="28" />
        {me.site_name}
      </a>
      <nav>
        {link('/app/', say('recipes'))}
        {link('/app/categories', say('categories'))}
        {link('/app/foods', say('foods'))}
        {me.account?.role === 'admin' ? link('/app/people', say('people')) : null}
        {link('/app/settings', say('settings'))}
        {link('/app/changelog', say('changelog'), me.changelog_unread)}
      </nav>
      <button
        type="button"
        class="link"
        onClick={() => {
          void api.post('/api/auth/logout').then(reload)
        }}
      >
        {say('sign_out')}
      </button>
    </header>
  )
}

const NEXT = 'byggvir_next'

const langOf = (me: Me): Lang =>
  navigator.language.startsWith('en') ? 'en' : navigator.language.startsWith('sv') ? 'sv' : me.default_lang

const App = () => {
  const [me, setMe] = useState<Me>()
  const reload = async () => setMe(await api.get<Me>('/api/me'))

  useEffect(() => {
    void reload()
  }, [])

  const lang = me === undefined ? undefined : langOf(me)

  useEffect(() => {
    if (lang !== undefined) runTimers(lang)
  }, [lang])

  if (me === undefined || lang === undefined) return null

  const shared: Shared = { me, say: sayIn(lang), lang, reload }

  if (location.pathname === '/app/link') {
    return (
      <main class="narrow">
        <Link {...shared} />
      </main>
    )
  }

  const asked = new URLSearchParams(location.search).get('next')
  if (asked?.startsWith('/oauth/authorize?') === true) sessionStorage.setItem(NEXT, asked)

  const next = sessionStorage.getItem(NEXT)
  if (me.account !== null && next?.startsWith('/oauth/authorize?') === true) {
    sessionStorage.removeItem(NEXT)
    location.replace(next)

    return null
  }

  const joining = location.pathname.startsWith('/app/join')

  if (me.account === null) {
    return <main class="narrow">{joining ? <Join {...shared} /> : <Login {...shared} />}</main>
  }

  return (
    <LocationProvider scope="/app">
      <Nav {...shared} />
      <main>
        <Router>
          <Route path="/app/" component={() => <Home {...shared} />} />
          <Route path="/app/new" component={() => <Editor {...shared} />} />
          <Route
            path="/app/r/:id"
            component={({ id }: { id: string }) => <Editor {...shared} id={id} key={id} />}
          />
          <Route path="/app/categories" component={() => <Categories {...shared} />} />
          <Route path="/app/foods" component={() => <Foods {...shared} />} />
          <Route path="/app/people" component={() => <People {...shared} />} />
          <Route path="/app/settings" component={() => <Settings {...shared} />} />
          <Route path="/app/changelog" component={() => <Changelog {...shared} />} />
          <Route default component={() => <Home {...shared} />} />
        </Router>
      </main>
    </LocationProvider>
  )
}

const root = document.querySelector('#app')
if (root !== null) render(<App />, root)
