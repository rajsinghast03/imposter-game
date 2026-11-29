interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}

export function Toggle({ checked, onChange, label, description }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-4 py-3 text-left"
    >
      <span className="flex-1">
        <span className="block font-body font-bold text-[15px] text-ink">{label}</span>
        {description && <span className="block text-[13px] text-ink-soft mt-0.5">{description}</span>}
      </span>
      <span
        className="relative w-12 h-7 rounded-full transition-colors duration-200 flex-shrink-0"
        style={{ background: checked ? 'linear-gradient(180deg,#8A62FF,#5B2DD6)' : '#DCD0FF' }}
      >
        <span
          className="absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200"
          style={{ transform: checked ? 'translateX(24px)' : 'translateX(4px)' }}
        />
      </span>
    </button>
  );
}
