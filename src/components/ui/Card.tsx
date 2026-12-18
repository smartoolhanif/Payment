import React from 'react';
import { classNames } from '../../utils/format';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const padClasses = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-7 sm:p-8',
};

export function Card({ padding = 'md', className, children, ...props }: CardProps) {
  return (
    <div className={classNames('pn-card overflow-hidden', padClasses[padding], className)} {...props}>
      {children}
    </div>
  );
}
