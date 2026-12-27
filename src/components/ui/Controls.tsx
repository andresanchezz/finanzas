import React from 'react';
import { Check } from 'lucide-react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  accentClass?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div className="segmented" role="tablist">
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`segmented-btn ${isActive ? 'active' : ''} ${
              isActive && opt.accentClass ? opt.accentClass : ''
            }`}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface ColorPickerProps {
  colors: string[];
  value: string;
  onChange: (color: string) => void;
}

export const ColorPicker: React.FC<ColorPickerProps> = ({
  colors,
  value,
  onChange,
}) => (
  <div className="color-grid">
    {colors.map((c) => {
      const selected = c.toLowerCase() === value.toLowerCase();
      return (
        <button
          key={c}
          type="button"
          className={`color-swatch ${selected ? 'selected' : ''}`}
          style={{ backgroundColor: c }}
          aria-label={`Color ${c}`}
          onClick={() => onChange(c)}
        >
          {selected && <Check size={14} strokeWidth={2.5} />}
        </button>
      );
    })}
  </div>
);

interface ToggleRowProps {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const ToggleRow: React.FC<ToggleRowProps> = ({
  title,
  description,
  checked,
  onChange,
}) => (
  <button
    type="button"
    className="toggle-row"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    style={{ width: '100%', textAlign: 'left' }}
  >
    <div>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{title}</div>
      {description && (
        <div className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
          {description}
        </div>
      )}
    </div>
    <span className={`switch ${checked ? 'on' : ''}`}>
      <span className="switch-knob" />
    </span>
  </button>
);
