import { useEffect } from 'react'
import { AboutPage } from './components/AboutPage'
import { ChangelogPage } from './components/ChangelogPage'
import { HomePage } from './components/HomePage'
import { Layout } from './components/Layout'
import { NotFoundPage } from './components/NotFoundPage'
import { PrivacyPage } from './components/PrivacyPage'
import { ToolPage } from './components/ToolPage'
import { ABOUT_TITLE, CHANGELOG_TITLE, PRIVACY_TITLE, resolveRoute } from './lib/routes'
import { TOOL_PAGES } from './tools'

const SITE = 'HellHunter Tools'

export default function App() {
  const route = resolveRoute(window.location.pathname)
  const title =
    route.page === 'tool'
      ? `${route.tool.name} · ${SITE}`
      : route.page === 'privacy'
        ? `${PRIVACY_TITLE} · ${SITE}`
        : route.page === 'about'
          ? `${ABOUT_TITLE} · ${SITE}`
          : route.page === 'changelog'
            ? `${CHANGELOG_TITLE} · ${SITE}`
            : route.page === 'notFound'
              ? `Page not found · ${SITE}`
              : SITE

  useEffect(() => {
    document.title = title
  }, [title])

  if (route.page === 'home') {
    return (
      <Layout home>
        <HomePage />
      </Layout>
    )
  }
  if (route.page === 'tool') {
    const Page = TOOL_PAGES[route.tool.slug]
    return (
      <Layout>
        <ToolPage tool={route.tool}>
          <Page />
        </ToolPage>
      </Layout>
    )
  }
  if (route.page === 'privacy') {
    return (
      <Layout>
        <PrivacyPage />
      </Layout>
    )
  }
  if (route.page === 'about') {
    return (
      <Layout>
        <AboutPage />
      </Layout>
    )
  }
  if (route.page === 'changelog') {
    return (
      <Layout>
        <ChangelogPage />
      </Layout>
    )
  }
  return (
    <Layout>
      <NotFoundPage />
    </Layout>
  )
}
