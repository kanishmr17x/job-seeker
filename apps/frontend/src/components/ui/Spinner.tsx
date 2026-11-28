interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-8 w-8 border-[3px]',
};

export function Spinner({
  size = 'md',
  label = 'Loading',
  decorative = false,
  className = '',
}: SpinnerProps) {
  return (
    <span
      role={decorative ? undefined : 'status'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? 'true' : undefined}
      className={`inline-block animate-spin motion-reduce:animate-none rounded-full border-current border-t-transparent ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({
  message = 'Loading your workspace...',
}: LoadingScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-4 text-slate-600">
      <Spinner size="lg" className="text-indigo-600" label={message} />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}
