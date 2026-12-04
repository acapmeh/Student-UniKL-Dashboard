'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  detectInstallPlatform,
  type InstallPlatform,
} from '@/lib/pwaHelper';
import {
  buildVleLaunchPlan,
  launchIosVleWithFallback,
} from '@/lib/vleLauncher';

export type VleSmartLinkProps = {
  url?: string;
  children: React.ReactNode;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>;

/**
 * Platform-aware UniKL VLE anchor link.
 * Initializes as `'desktop'` during SSR/hydration and upgrades on mount to avoid mismatches.
 */
export function VleSmartLink({
  url,
  children,
  onClick,
  ...rest
}: VleSmartLinkProps) {
  const [platform, setPlatform] = useState<InstallPlatform>('desktop');
  const cleanupLaunchRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setPlatform(
        detectInstallPlatform(
          navigator.userAgent ?? '',
          navigator.maxTouchPoints ?? 0
        )
      );
    }

    return () => {
      cleanupLaunchRef.current?.();
      cleanupLaunchRef.current = null;
    };
  }, []);

  const plan = buildVleLaunchPlan(url, platform);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(e);
    if (e.defaultPrevented) {
      return;
    }

    if (plan.mode === 'ios-scheme') {
      e.preventDefault();
      cleanupLaunchRef.current?.();
      cleanupLaunchRef.current = launchIosVleWithFallback(
        plan.href,
        plan.fallbackUrl
      );
    }
  };

  return (
    <a
      {...rest}
      href={plan.href}
      target={plan.targetBlank ? '_blank' : undefined}
      rel={plan.targetBlank ? 'noopener noreferrer' : undefined}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}

export default VleSmartLink;
