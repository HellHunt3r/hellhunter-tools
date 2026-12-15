export const REPO_URL = 'https://github.com/HellHunt3r/tools'

/** The privacy policy, the terms and the contact page. They are on
 * hellhunter.dev and are valid for this site too: what the server logs and
 * for how long, the rights a visitor has, the terms of using the site, and
 * how to reach the operator. This site has no second copy of any of them. */
export const PRIVACY_POLICY_URL = 'https://hellhunter.dev/privacy/'
export const TERMS_URL = 'https://hellhunter.dev/terms/'
export const CONTACT_URL = 'https://hellhunter.dev/contact/'
/** The part of the privacy policy about the server's logs. */
export const SERVER_LOGS_URL = `${PRIVACY_POLICY_URL}#logs`

/** The commit the site was built from; empty when the build did not know. */
export const BUILD_COMMIT: string = __BUILD_COMMIT__
