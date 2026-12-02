import * as React from 'react';
import { cn } from '@/lib/cn';
import { inputClassName } from './form-styles';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputClassName, className)} {...props} />;
  }
);

Input.displayName = 'Input';
