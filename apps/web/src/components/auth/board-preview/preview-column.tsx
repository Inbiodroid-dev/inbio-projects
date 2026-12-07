type PreviewColumnProps = {
  title: string;
  children: React.ReactNode;
};

export function PreviewColumn({ title, children }: PreviewColumnProps) {
  return (
    <div className="min-w-0 flex-1 space-y-2 rounded-lg bg-muted/60 p-2">
      <div className="truncate px-0.5 font-medium text-muted-foreground">
        {title}
      </div>
      {children}
    </div>
  );
}
