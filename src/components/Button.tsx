import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'plain' }

export function Button({ variant = 'plain', className = '', ...rest }: Props) {
  const look =
    variant === 'primary'
      ? 'border-accent bg-accent text-bg hover:brightness-110'
      : 'border-border bg-surface text-text hover:border-accent'
  return (
    <button
      type="button"
      className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold max-sm:min-h-11 max-sm:min-w-11 disabled:cursor-default disabled:opacity-50 ${look} ${className}`}
      {...rest}
    />
  )
}
