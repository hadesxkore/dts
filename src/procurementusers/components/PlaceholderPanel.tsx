type PlaceholderPanelProps = {
  title: string
  description: string
}

export default function PlaceholderPanel({ title, description }: PlaceholderPanelProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
      <div className="text-base font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{description}</div>
    </div>
  )
}
