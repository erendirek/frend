interface DateDividerProps {
  label: string;
}

export default function DateDivider({ label }: DateDividerProps) {
  return (
    <div data-testid="date-divider" className="flex items-center gap-3 px-4 py-2">
      <div className="h-px flex-1 bg-border-subtle" />
      <span className="text-xs font-medium text-text-faint">{label}</span>
      <div className="h-px flex-1 bg-border-subtle" />
    </div>
  );
}
