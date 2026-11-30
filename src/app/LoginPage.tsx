import { type FormEvent, useState } from 'react'

type LoginPageProps = {
  onLogin: () => void
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [showSignUpMessage, setShowSignUpMessage] = useState(false)

  function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (email.trim().toLowerCase() === 'demo@raasta.com' && password === 'raasta123') {
      setError('')
      onLogin()
      return
    }

    setError('That email or password doesn’t look right. Please try again.')
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="wordmark" aria-label="Raasta">
          <span className="wordmark-mark">r</span>
          <span>raasta</span>
        </div>
      </header>

      <section className="login-layout" aria-labelledby="login-title">
        <div className="login-content">
          <p className="eyebrow">A calmer way forward</p>
          <h1 className="login-heading" id="login-title">Welcome to Raasta</h1>
          <p className="login-intro">Sign in to continue with clear, voice-first guidance.</p>

          <form className="login-card" onSubmit={submitLogin}>
            <div className="login-field">
              <label htmlFor="login-email">Email or username</label>
              <input
                id="login-email"
                name="username"
                type="text"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {error && <p className="error-message login-error" role="alert">{error}</p>}
            <button className="primary-button login-submit" type="submit">Log in</button>
            <p className="login-signup">
              Don’t have an account?{' '}
              <button
                className="login-signup-link"
                type="button"
                onClick={() => setShowSignUpMessage(true)}
              >
                Sign Up
              </button>
            </p>
            {showSignUpMessage && <p className="login-signup-message" role="status">Sign up is coming soon.</p>}
          </form>
        </div>
      </section>

      <footer className="footer-note">
        <span>Voice-first guidance for everyday paperwork</span>
        <span className="footer-divider" aria-hidden="true" />
        <span>Demo mode</span>
      </footer>
    </main>
  )
}
