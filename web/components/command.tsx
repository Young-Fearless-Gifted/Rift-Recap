'use client'

import { useState } from 'react'

/** The slash command that answers with the same thing in Discord. Press to copy it. */
export function Command({ name }: { name: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(name)
      setCopied(true)
      setTimeout(() => setCopied(false), 2_500)
    } catch {
      // No clipboard here. The command is still readable on the button.
    }
  }

  return (
    <button type="button" className="command" onClick={copy}>
      {copied ? 'Copied. Paste it in Discord.' : <>In Discord <code>{name}</code></>}
    </button>
  )
}
