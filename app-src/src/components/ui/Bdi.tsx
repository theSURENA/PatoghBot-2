import React from 'react';

interface BdiProps {
  children: React.ReactNode;
  className?: string;
  mono?: boolean;
}

/**
 * Isolates Latin brand names, commands, variables, handles, and URLs inside Persian RTL sentences.
 */
export function Bdi({ children, className = '', mono = false }: BdiProps) {
  return (
    <bdi
      dir="auto"
      className={`inline-block ${mono ? 'font-mono' : ''} ${className}`.trim()}
    >
      {children}
    </bdi>
  );
}
