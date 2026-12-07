import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* The app is already dark. Without these, Chrome's Auto Dark Mode and Dark Reader
            "fix" it and invert small dark images like the timeline covers. */}
        <meta name="color-scheme" content="dark" />
        <meta name="darkreader-lock" />
        {/* Fonts: lib/fonts.js (next/font, self-hosted). */}
      </Head>
      <body className="bg-base">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
