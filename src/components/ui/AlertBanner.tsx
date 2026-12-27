import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

interface AlertBannerProps {
  tone?: 'info' | 'warn' | 'error' | 'success';
  children: React.ReactNode;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  tone = 'info',
  children,
}) => {
  const toneClass =
    tone === 'error'
      ? 'is-error'
      : tone === 'warn'
        ? 'is-warn'
        : tone === 'success'
          ? 'is-success'
          : '';

  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'warn'
        ? AlertTriangle
        : tone === 'success'
          ? CheckCircle2
          : Info;

  return (
    <div className={`notice-box ${toneClass}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={15} />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
};
