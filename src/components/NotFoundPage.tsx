export function NotFoundPage() {
  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold">Page not found</h1>
      <p className="mt-0 text-text-muted">
        There is no page at this address.{' '}
        <a href="/" className="text-accent">
          See all tools
        </a>
        .
      </p>
    </>
  )
}
